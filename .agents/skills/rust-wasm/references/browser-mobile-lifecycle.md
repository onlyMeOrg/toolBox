# Browser & Mobile Lifecycle Reference (WebKit / Chromium / Firefox)

## 1. Module Loading, Workers, CSP & `AudioWorklet`

- Always use object form `init({ module_or_path: wasmUrl })` with `?url` (positional `init(url)` is deprecated since `wasm-bindgen 0.2.93`).
- Provide MIME fallback when `application/wasm` is missing or in restricted WebViews (`WKWebView`): catch `TypeError` from `instantiateStreaming`, fetch `arrayBuffer()`, check the 4-byte magic header (`00 61 73 6d`) — seeing `3c 21 44 4f` (`"<!DO"`) or `4e 6f 74 20` (`"Not "`) means an HTML SPA fallback or 404.
- In Dedicated Web Workers, attach `self.onmessage` **synchronously at top level** and `await init()` inside the handler so early messages posted during compilation are not dropped.
- Under strict CSP, include `'wasm-unsafe-eval'` in `script-src` (never `'unsafe-eval'`).
- **`AudioWorkletGlobalScope`:** lacks `fetch`, `TextEncoder`/`TextDecoder` (Firefox `#1826432`), and `Performance`. Compile on main thread/Worker via `WebAssembly.compileStreaming`, pass the compiled `WebAssembly.Module` via `processorOptions` (never `node.port.postMessage()`, which fails on Chrome — Chromium `#40855462`), and instantiate with `new WebAssembly.Instance(module, imports)` over lean `extern "C"` FFI.

## 2. Canvas, High-DPI, Input Prediction & Virtual Keyboard

- Request `{ desynchronized: true, alpha: false }` (add `willReadFrequently: true` for frequent `getImageData()`) and **read back** `ctx.getContextAttributes()` since mobile compositors may silently ignore hints. For WebGPU, pass presentation attributes to `GPUCanvasContext.configure()`.
- Track dimensions via `ResizeObserver`: prefer `entry.devicePixelContentBoxSize[0]`, falling back to `entry.contentBoxSize[0]` × `Math.min(window.devicePixelRatio || 1, 2.0)` on Safari, and enforce a hard cap (`<= 4096px`) to prevent WebKit Jetsam OOM or blank canvases on 3× OLED displays.
- Combine `e.getCoalescedEvents()` with `e.getPredictedEvents()` (capped to 1–3 points) and dispatch once per frame to the Worker.
- Mobile virtual keyboard: use `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content">`, CSS `env(safe-area-inset-*)`, and `window.visualViewport` (`Math.max(0, window.innerHeight - vv.height - vv.offsetTop)`).

## 3. Local-First Persistence (OPFS, SQLite, Web Locks & BFCache)

- Call `await navigator.storage.persist()` on main thread after user interaction (prevents iOS Safari 7-day inactivity eviction).
- Pre-check `await navigator.storage.estimate()` (works in Workers; Safari/PWA ~60% vs. embedded `WKWebView` ~15%; throws `TypeError` on opaque origins) and handle `QuotaExceededError`.
- Instantiate SQLite directly inside your own Dedicated Web Worker (`sqlite-wasm-rs`, `wa-sqlite`, or `@sqlite.org/sqlite-wasm` `oo1.OpfsDb` — **never** deprecated `Worker1`/`Promiser1`).
- **`FileSystemSyncAccessHandle` lock modes:** default `"readwrite"` takes an exclusive lock and throws `DOMException("NoModificationAllowedError")` on contention (`"read-only"` allows concurrent readers; `"readwrite-unsafe"` requires external coordination).
  - Prefer `opfs-sahpool` / `AccessHandlePoolVFS` for lowest single-writer latency with `navigator.locks.request('opfs-leader', { mode: 'exclusive' }, ...)` + `BroadcastChannel` follower RPC; or `OPFSCoopSyncVFS` for filesystem transparency and lazy multi-tab sharing.
  - **`LockManager.request()` guards:** never use `steal: true` on OPFS (prior holder keeps writing); avoid `-`-prefixed lock names and `signal` combined with `ifAvailable`/`steal` (throw `NotSupportedError`).
- Always `try/catch` OPFS init to fall back to IndexedDB / in-memory in Safari Private Browsing.
- **BFCache (`pagehide` / `pageshow`):** on `pagehide`, abort active streams, flush state, close WebSockets, `.close()` open OPFS handles, and release active Web Locks; restore/re-elect only on `pageshow` when `event.persisted === true`.

## 4. Real-Time Audio, SPSC & iOS `'interrupted'`

- Use wait-free SPSC ring buffers over `SharedArrayBuffer` (`AtomicU32`/`AtomicUsize` `Acquire`/`Release`, `ringbuf::StaticRb`, `rtrb`) carrying **strictly `Copy`/POD payloads** (`RUSTSEC-2026-0293/0274` double-free if `Drop` panics). Fall back to recycled `MessagePort` buffers without SAB.
- Use `Atomics.waitAsync()` (Baseline 2025: Chrome 90+, Safari 16.4+, Firefox 145+) for non-blocking main-thread SAB waits (never rejects; never read shared memory before the Promise settles).
- Inside `AudioWorkletProcessor.process()` (128-frame quantum): zero JS allocations, zero `Atomics.wait()`, zero `web_time::Instant::now()`, **zero-fill trailing samples** on partial fills (`cpal` stale-audio fix), and refresh cached `Float32Array` only if `view.buffer !== wasm.memory.buffer`.
- On iOS Safari, resume `AudioContext` when `state === 'suspended' || state === 'interrupted'` inside `pointerdown`/`touchstart` and `visibilitychange` (`visible`); pause visual `requestAnimationFrame` on `visibilitychange` (`hidden`). Keep offline rendering/export in a Dedicated Web Worker.

## 5. WebGPU (`wgpu`), WebGL Mobile & Haptics

- Request conservative mobile limits (`wgpu::Limits::downlevel_defaults()` / `downlevel_webgl2_defaults().using_resolution(adapter.limits())`).
- Guard `navigator.gpu?.requestAdapter()` returning `null` and WebGPU limit drift (e.g., Chromium removing legacy shader limits, `pixels#422`).
- Explicitly invalidate WebGL resource handles after delete (`miniquad#633`: stale handles may silently pass on desktop Chrome but abort Wasm on iOS Safari and Android Chrome).
- Handle loss (`webglcontextlost`/`restored`, `GPUDevice.lost`, `SurfaceError::Lost | Outdated`), attach `uncapturederror`, and wrap dynamic allocations in `pushErrorScope('out-of-memory' | 'validation')`.
- **Async GPU readback (`wgpu` v31 `#10307`):** use a 2–3 staging buffer ring (`MAP_READ | COPY_DST`) with non-blocking `map_async`, **drop `BufferView`/`BufferViewMut` before `Device::poll()`, `Queue::submit()`, `Surface::configure()`, or `destroy()`**, and call `unmap()` immediately after reading.
- **Haptics:** Android uses `navigator.vibrate(15)`; iOS 18+ Safari (no Vibration API or `GamepadHapticActuator.playEffect()`) uses `<input type="checkbox" switch>` triggered via `.click()` on its `<label>` inside a user gesture.

## 6. Cross-Origin Isolation, `wasm32` vs. `wasm64` & Bounded Memory

- `SharedArrayBuffer` requires `COOP: same-origin` + `COEP: require-corp` (prefer `require-corp` over `credentialless` for Safari `AudioWorklet`) + `CORP` on SW-cached subresources. `Document-Isolation-Policy` (Chromium 137+) is still Chromium-only (`WebKit #399` open) — keep COOP+COEP or a non-SAB fallback. Verify `window.crossOriginIsolated === true`.
- Stay on `wasm32-unknown-unknown`: even though JSPI reached Safari 27 and Memory64/Relaxed SIMD reached Safari 27.3, `iOS <= 26` remains unsupported, `wasm64-unknown-unknown` is still Tier 3 in `rustc` (no prebuilt `std`, requires `-Z build-std`, no official CI), and `wasm64` adds pointer overhead + pending thread/JSPI caveats in `wasm-bindgen`. Shard `> 4 GiB` workloads across `wasm32` workers or ship a compat build (`@wllama/wllama-compat`).
- Cap `WebAssembly.Memory({ initial, maximum, shared: true })` (and linker `--max-memory`) conservatively (256–512 MB / 4096–8192 pages) to avoid immediate OOM on iOS Safari and across reloads.
