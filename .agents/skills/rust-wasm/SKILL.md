---
name: rust-wasm
description: >-
  Develop, optimize, profile, and debug production Rust code compiled to WebAssembly (Wasm)
  for mobile (iOS Safari/WebKit, Chrome Android) and desktop browsers, Web Workers, AudioWorklet,
  Node.js, and WASI runtimes. Use when working with wasm32-unknown-unknown, wasm-bindgen,
  web-sys, js-sys, zero-copy linear memory, JSPI, OPFS/SQLite, WebGPU (wgpu), SIMD128,
  or shrinking and auditing .wasm binaries.
---

# Rust + WebAssembly (v1.7)

Operational runbook for architecting, implementing, testing, and profiling production Rust + Wasm systems across mobile and desktop browsers. Synced with `@rust-wasm` v1.7 (25/12/2026) and structured for progressive disclosure.

## 0. Check Local Toolchain Versions First

Several rules below reference moving ecosystem milestones (e.g., `Safari 27.3`, `wgpu v31`, `rkyv >= 0.8.17`, `wasm64` Tier 3, `binaryen version_134.a`). Before applying version-specific workarounds, inspect the active workspace first:

```bash
rustc --version && rustup target list --installed
wasm-bindgen --version 2>/dev/null || true
grep -E 'wasm-bindgen|wgpu|rkyv|getrandom|talc|ringbuf|rtrb' Cargo.toml Cargo.lock 2>/dev/null | head -n 40
```

Pin `wasm-bindgen-cli` to the exact `wasm-bindgen` crate version in `Cargo.lock`.

## 1. Decision Matrix (Choose Before Coding)

| Concern | Default Production Choice | When to Deviate |
| --- | --- | --- |
| **Target triple** | `wasm32-unknown-unknown` | `wasm32-wasip1`/`wasip2` only for server/CLI/edge (avoid `jco` in mobile DOM/WebGPU/AudioWorklet hot loops). Stay off `wasm64-unknown-unknown` (Tier 3 in `rustc`, no prebuilt `std`, iOS `<= 26` unsupported). |
| **Build pipeline** | `cargo build --release --target wasm32-unknown-unknown` + pinned `wasm-bindgen-cli` + `wasm-opt` | `wasm-pack --target web` (Workers/vanilla) or `--target bundler` (Vite/Webpack). |
| **Small structured FFI** | `serde-wasm-bindgen` + `Result<JsValue, JsError>` (optionally `tsify` `js` feature) | Never use `serde-wasm-bindgen` for multi-MB payloads or inside hot JS closures (`from_value()` table bloat). |
| **Bulk/frame payloads** | Persistent Rust buffer + fresh `TypedArray` view over `wasm.memory.buffer` (`bytemuck`/`zerocopy`, `TextEncoder.encodeInto`, `wasm-streams`, `rkyv >= 0.8.17`, `postcard`/`oxicode`) | Copy tiny retained slices (`<= 3 KiB`) out of huge parent blocks to avoid buffer pinning (`loro#1367`). |
| **SIMD128** | `-C target-feature=+simd128` + `fearless_simd` (`no_std`, zero-dep) | Ship dual scalar/SIMD gated by `WebAssembly.validate()` for old WebViews; add `+relaxed-simd` only when cross-arch NaN determinism is not required. |
| **Async / JSPI** | `wasm-bindgen-futures` with `&self` + `Rc<RefCell<T>>` scoped borrows | If using JSPI (`WebAssembly.Suspending`/`promising`), serialize **every** suspending export per instance through a single Promise queue to prevent silent `$__stack_pointer` corruption, and keep `Suspending` out of hot loops (`~7.6x` overhead). |
| **Local-first storage** | Dedicated Worker + SQLite (`opfs-sahpool` + `navigator.locks` leader / `BroadcastChannel`, or `OPFSCoopSyncVFS`) | Always `try/catch` OPFS for Safari Private fallback (IndexedDB/memory), pre-check `navigator.storage.estimate()`, and abort/close streams, handles, and locks on `pagehide` (BFCache). |
| **Audio DSP** | `AudioWorklet` with `extern "C"` FFI (`no_std`) + wait-free SPSC (`Copy`/POD only) | Pass `WebAssembly.Module` via `processorOptions` (never `node.port.postMessage()` — Chromium `#40855462`). Zero-fill partial buffers; keep heavy offline export in a Dedicated Worker. |
| **Allocator** | Default `dlmalloc` + `panic = "abort"` | `talc` (`WasmGrowAndExtend` only — avoid `WasmGrowAndClaim`, `talc#51`), `wasmalloc` (single-threaded only, refuses `+atomics`), or `bumpalo::Bump::reset()` per frame. Never `wee_alloc`. |

## 2. Production `Cargo.toml` Baseline

Enable `getrandom`'s `wasm_js` feature **only** in the final app/binary crate (never in reusable libraries).

```toml
[lib]
crate-type = ["cdylib", "rlib"]

[dependencies]
wasm-bindgen = "0.2"
wasm-bindgen-futures = "0.4"
js-sys = "0.3"
serde = { version = "1.0", features = ["derive"] }
serde-wasm-bindgen = "0.6"
web-time = "1.1"
console_error_panic_hook = "0.1"
web-sys = { version = "0.3", features = ["console", "Window", "Document", "EventTarget"] }

[profile.release]
opt-level = "s"   # Use "z" when binary size outweighs loop throughput
lto = true
codegen-units = 1
panic = "abort"
strip = true
```

## 3. Executable Verification & Profiling Runbook

Always validate hypotheses with real builds, tests, and binary measurements:

1. **Unit & contract tests:**
   ```bash
   cargo test
   node --test   # JS/Wasm contract smoke tests (memory.grow, <!DO, High-DPI, pagehide, JSPI, AudioWorklet)
   ```
2. **Pre-strip feature & size audit (CRITICAL ORDER):**
   - Inspect `target_features` (e.g., `+simd128`) and run `twiggy` **before** `strip = true` / `wasm-tools strip --all` (which delete `"name"` and `target_features`). Do **not** rely on raw `0xFD` byte scans over the `code` section (false positives inside LEB128 immediates).
   ```bash
   twiggy top -n 20 pkg/app_bg.wasm
   twiggy dominators pkg/app_bg.wasm
   twiggy monos pkg/app_bg.wasm
   ```
3. **Post-build optimization & Brotli budget check (target `<= 350 KiB` Brotli per core pillar):**
   ```bash
   # Optional before wasm-opt (requires debug = true in release; ALWAYS re-validate SIMD builds after snipping):
   # wasm-snip --snip-rust-fmt-code --snip-rust-panicking-code -o pkg/snipped.wasm pkg/app_bg.wasm
   wasm-opt -Oz --enable-bulk-memory --enable-multivalue --enable-reference-types \
     --enable-nontrapping-float-to-int --enable-simd -o pkg/app_bg.wasm pkg/app_bg.wasm
   brotli -q 11 -c pkg/app_bg.wasm | wc -c
   ```
4. **Runtime validation:** verify `WebAssembly.validate(bytes)` and bit-exact golden hashes (SHA-256) for deterministic DSP/tile kernels across Node.js and Chromium.

## 4. Deep References (Load On Demand)

Read only the reference file relevant to the current task:

- **Zero-copy memory, binary framing, decoders, async FFI, JSPI & RAII:** [references/memory-ffi-jspi.md](./references/memory-ffi-jspi.md)
- **Browser distribution, High-DPI, OPFS/Web Locks, AudioWorklet, WebGPU/WebGL, haptics & COI:** [references/browser-mobile-lifecycle.md](./references/browser-mobile-lifecycle.md)
- **Build-vs-Buy Brotli budgets, `wasm-opt`/`wasm-snip`/`wizer`, `twiggy`, SIMD & allocators:** [references/build-size-profiling.md](./references/build-size-profiling.md)

## 5. Final Review Checklist (Anti-Patterns)

- `[lib] crate-type` includes `"cdylib"`; no `wee_alloc` or `instant`; `getrandom/wasm_js` only in app crate.
- No `std::time::Instant::now()` on `wasm32-unknown-unknown`; no `web-time` inside `AudioWorkletGlobalScope`.
- No `#[wasm_bindgen] async fn` taking `&mut self`; structured async uses `serde-wasm-bindgen` + `Result<JsValue, JsError>`; JSPI serializes overlapping `promising` calls per instance (no intermediate JS frames, no `Suspending` in `WebAssembly.Table`, no hot-loop `Suspending`); `WebAssembly.RuntimeError` triggers Worker re-instantiation.
- Large `#[wasm_bindgen]` structs freed deterministically (`.free()` / `using`); DOM listeners use RAII drop guards instead of `Closure::forget()`.
- `TypedArray` views refreshed from a fresh `ptr()` after every kernel/resize (`memory.grow()` + `std::mem::swap`); 4/8-byte aligned; untrusted decoder lengths capped before `Vec::with_capacity()`; tiny retained slices copied out of huge parent buffers.
- Loader uses `init({ module_or_path })` + `?url`, MIME `arrayBuffer()` fallback diagnosing `<!DO` HTML 404s, top-level synchronous Worker `onmessage`, `'wasm-unsafe-eval'` CSP, and `AudioWorklet` `processorOptions`.
- Canvas verifies `ctx.getContextAttributes()`, clamps DPR (`<= 2.0`) and pixels (`<= 4096px`), tracks `visualViewport`, pauses rAF on `visibilitychange` (`hidden`), guards `requestAdapter() == null` / WebGPU limit drift / WebGL handle invalidation, and drops `BufferView` before `poll`/`submit`/`configure`/`destroy`.
- Storage calls `persist()` (main thread) and `estimate()` (Workers) + `QuotaExceededError`, uses Dedicated Worker SQLite (never `Worker1`/`Promiser1`), handles `NoModificationAllowedError`, forbids `steal: true` / `-`-prefixed Web Locks, falls back in Safari Private, and aborts/closes streams, handles, and locks on `pagehide`.
- `AudioContext` resumes on both `'suspended'` and iOS `'interrupted'`; `process()` does zero JS allocations and zero-fills partial fills; SPSC carries `Copy`/POD only; `Atomics.waitAsync()` for main-thread SAB waits; `WebAssembly.Memory maximum` capped (256–512 MB) for iOS WebKit.
