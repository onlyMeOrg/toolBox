# Memory, Zero-Copy FFI, Async & JSPI Reference

## 1. Zero-Copy Shared Memory (`FrameBuffer`)

Passing `Vec<u8>` or `&[u8]` across `#[wasm_bindgen]` copies on every call. Keep a persistent Rust buffer, batch high-frequency updates into flat linear arrays, use `bumpalo::Bump` (`#![no_std]`, O(1) `reset()`) for ephemeral per-frame scratch buffers, and expose `(ptr, len)`:

```rust
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct FrameBuffer {
    pixels: Vec<u8>,
}

#[wasm_bindgen]
impl FrameBuffer {
    #[wasm_bindgen(constructor)]
    pub fn new(width: usize, height: usize) -> Self {
        Self { pixels: vec![0; width * height * 4] }
    }
    pub fn pixels_ptr(&self) -> *const u8 { self.pixels.as_ptr() }
    pub fn pixels_len(&self) -> usize { self.pixels.len() }
}
```

In JS/TS, always re-read `wasm.memory.buffer`, `ptr`, and `len` immediately before creating the view (survives both `memory.grow()` buffer detachment and `std::mem::swap`), and free deterministically:

```ts
import init, { FrameBuffer } from "./pkg/my_crate.js";
import wasmUrl from "./pkg/my_crate_bg.wasm?url";

const wasm = await init({ module_or_path: wasmUrl });
const fb = new FrameBuffer(512, 512);

function drawFrame(ctx: CanvasRenderingContext2D) {
  const pixels = new Uint8ClampedArray(wasm.memory.buffer, fb.pixels_ptr(), fb.pixels_len());
  ctx.putImageData(new ImageData(pixels, 512, 512), 0, 0);
}
// On unmount/teardown: fb.free();
```

### TypedArray Alignment Guard
- Multi-byte views (`Float32Array`, `Uint32Array`, `Float64Array`) throw `RangeError` if `byteOffset` is not aligned to 4/8 bytes. Allocate properly typed vectors (`Vec<f32>`) or `#[repr(C, align(8))]` structs rather than arbitrary offsets inside `Vec<u8>`.

## 2. Bulk Text, Binary Framing, Streaming & Decoder Hardening

- **Large text/JSON:** pre-allocate/resize a reusable `Vec<u8>` in Rust, re-fetch `wasm.memory.buffer` after resize, and write directly via `new TextEncoder().encodeInto(payload, new Uint8Array(wasm.memory.buffer, ptr, cap))`.
- **Multi-GB streaming:** bridge browser streams via `wasm-streams` (`ReadableStream` -> `AsyncRead`) **after** checking `await navigator.storage.estimate()` + handling `QuotaExceededError`, falling back to IndexedDB/memory in Safari Private Browsing, and aborting/closing active OPFS streams and handles on `pagehide` (BFCache).
- **Compact binary framing:**
  - `bytemuck` / `zerocopy` (`FromBytes`/`IntoBytes`) over `#[repr(C)]` PODs for flat numeric/sensor arrays (zero `.wasm` bloat, compile-time alignment checks).
  - `rkyv >= 0.8.17` (fixes `RUSTSEC-2026-0233/0234/0235` UAF/OOB on malformed archives) for complex nested graphs needing zero-copy random access.
  - `postcard` / `oxicode` (`no_std`, `BorrowDecode` successor to unmaintained `bincode`) for compact versioned wire/storage payloads.
  - `bitcode` strictly for ephemeral high-compression snapshots (no cross-version format stability).
- **Anti-OOM decoder guard (`loro#1349`):** always validate untrusted length/element-count headers against remaining input bytes and a hard cap **before** calling `Vec::with_capacity()`.
- **Anti-pinning (`loro#1367`):** copy tiny retained values (`<= 3 KiB`) out of large parent buffers (e.g., 4–64 KiB SSTable/KV blocks) instead of pinning the entire parent buffer with a zero-copy slice.

## 3. Preventing Borrow Panics, Typed Async FFI & Trap Recovery

- Never export `#[wasm_bindgen] pub async fn foo(&mut self)`: awaiting a Promise or invoking a re-entrant JS callback triggers runtime panic `recursive use of an object detected`.
- With `panic = "abort"`, any panic traps with `WebAssembly.RuntimeError: unreachable`, permanently poisoning linear memory and leaving `RefCell` borrows locked. Catch `WebAssembly.RuntimeError` at the Worker boundary and terminate + re-instantiate the Worker.

```rust
use serde::Serialize;
use std::cell::RefCell;
use std::rc::Rc;
use wasm_bindgen::prelude::*;

#[wasm_bindgen(start)]
pub fn start() {
    console_error_panic_hook::set_once();
}

#[derive(Serialize)]
struct SyncStatus { count: u32 }

#[wasm_bindgen]
pub struct AsyncClient {
    state: Rc<RefCell<u32>>,
}

#[wasm_bindgen]
impl AsyncClient {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self { state: Rc::new(RefCell::new(0)) }
    }

    pub async fn fetch_and_increment(&self, remote: js_sys::Promise) -> Result<JsValue, JsError> {
        {
            let mut count = self.state.borrow_mut();
            *count += 1;
        } // Guard dropped BEFORE .await
        let _ = wasm_bindgen_futures::JsFuture::from(remote)
            .await
            .map_err(|e| JsError::new(&format!("Promise rejected: {:?}", e)))?;
        let status = SyncStatus { count: *self.state.borrow() };
        Ok(serde_wasm_bindgen::to_value(&status)?)
    }
}
```

## 4. JSPI (`WebAssembly.Suspending` / `WebAssembly.promising`) Rules

Empirically validated on `rustc 1.98.1` (`wasm32-unknown-unknown`) + V8 Node `v26.5.0` (`onlyMeOrg/toolBox` PR #26):

1. **Silent linear stack corruption on overlapping calls:** JSPI switches the VM stack, but Rust shares one global `$__stack_pointer` in linear memory. When call A finishes while call B is still suspended, A's epilogue resets `$__stack_pointer` *above* B's live stack frame; the next call/allocation C silently overwrites B's live frame (`1,024/1,024 B` corrupted, zero exception).
   - **Mandatory mitigation:** serialize all suspending exports per Wasm instance through a **single Promise queue** (or isolate instances), ensuring errors in one call do not poison subsequent queued calls:
   ```js
   export function createInstanceQueue() {
     let tail = Promise.resolve();
     return (fn) => {
       const run = tail.then(fn, fn);
       tail = run.then(() => {}, () => {});
       return run;
     };
   }
   ```
2. **Spec traps:**
   - Suspending across any intermediate JS frame between `promising` and `Suspending` throws `WebAssembly.SuspendError`.
   - `WebAssembly.Suspending` is non-callable and throws `TypeError` if inserted into a `WebAssembly.Table` (`js-promise-integration#41`).
3. **Hot-loop cost:** a `Suspending` import costs `~46 ns` vs. `~6 ns` for a normal import (`~7.6x`) even when returning synchronously without suspending. Never place `Suspending` imports inside tight loops.

## 5. RAII Event Listeners & Clocks

Avoid `Closure::forget()` leaks in dynamic UI components; wrap `EventTarget` + `Closure` in an RAII `Drop` guard calling `remove_event_listener_with_callback`. Replace `std::time::{Instant, SystemTime}` with `web_time::{Instant, SystemTime}` on main thread and Dedicated Workers (never inside `AudioWorkletGlobalScope`, where `Performance` is absent and `Instant::now()` panics).
