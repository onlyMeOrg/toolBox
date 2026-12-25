# Build-vs-Buy Budgets, Post-Build Size, SIMD & Allocators Reference

## 1. Build-vs-Buy & Brotli Budget Discipline (`<= 350 KiB` Core Pillar)

Quantify Brotli footprint per pillar before adding crates and isolate heavy engines in lazy-loaded Dedicated Workers:

- **Build lean / `no_std` from scratch:**
  - Wait-free SPSC ring buffers (`AtomicU32` `Acquire`/`Release`, `ringbuf::StaticRb`, `rtrb`): `~1–3 KiB`.
  - Lean `extern "C"` FFI inside `AudioWorklet` (avoids `~15–30 KiB` of `wasm-bindgen` glue and avoids missing worklet globals).
- **Adopt mature crates (isolated Worker bundles when core budget is tight):**
  - ACID SQLite: `sqlite-wasm-rs` / `@sqlite.org/sqlite-wasm` with `opfs-sahpool` (`~350–450 KiB` Brotli, far smaller than pure-Rust `turso` Wasm at `~3.9 MB` gzipped) + Safari Private fallback.
  - CRDTs: `yrs` or `loro` (`~100–180 KiB` Brotli) storing periodic compacted snapshots in SQLite.
  - Text matching without `regex` Unicode table bloat: `aho-corasick` (literal multi-pattern) or pre-compiled `#![no_std] regex-automata` (`dfa-search`).

## 2. SIMD128 & Pre-Strip Feature Verification

- Enable fixed-width 128-bit SIMD in `.cargo/config.toml` (Chrome 91+, Firefox 89+, Safari/iOS 16.4+):
  ```toml
  [target.wasm32-unknown-unknown]
  rustflags = ["-C", "target-feature=+simd128"]
  ```
- Prefer `fearless_simd` (`no_std`, zero-dependency) over manual `unsafe core::arch::wasm32` intrinsics when writing portable SIMD kernels.
- **Empirical benchmark (`onlyMeOrg/toolBox`, `rustc 1.98.1`, 64×48 RGBA tile kernel):**
  - `std` debug: `1,672,965 B` raw / `311,409 B` Brotli q5 / `51.07 µs/frame`
  - `std` (`opt-level=z`, `lto=fat`, `panic=abort`, `strip=symbols`): `16,553 B` raw / `6,783 B` Brotli q5 / `4.72 µs/frame`
  - `no_std` scalar: `595 B` raw / `408 B` Brotli q5 / `5.85 µs/frame`
  - `no_std` + `simd128` (`v128_store`, stripped): `502 B` raw / `366 B` Brotli q5 / `0.28 µs/frame` (identical bit-exact RGBA SHA-256).
- **Pre-strip audit rule:** inspect the custom `target_features` section (`+simd128`, `+relaxed-simd`, `+atomics`) **before** `strip = true` / `wasm-tools strip --all`, because stripping deletes both `"name"` and `target_features`. Never use raw `0xFD` byte scans over the `code` section (false positives inside scalar LEB128 immediates).

## 3. Post-Build Pipeline (`wasm-snip`, `wasm-opt`, `twiggy`, `wizer`)

- **Profiling (run on unstripped binary with `"name"` section):**
  ```bash
  twiggy top -n 20 pkg/app_bg.wasm
  twiggy dominators pkg/app_bg.wasm
  twiggy monos pkg/app_bg.wasm
  ```
- **Snipping (`wasm-snip`):** optional before `wasm-opt` (`--snip-rust-fmt-code --snip-rust-panicking-code`, requires `[profile.release] debug = true` so `"name"` survives). **Always validate SIMD builds after snipping** (`wasm-snip#40`).
- **Optimizing (`wasm-opt`):** pin recent Binaryen (`version_134.a`+) and pass modern flags emitted by Rust >= 1.82:
  ```bash
  wasm-opt -Oz --enable-bulk-memory --enable-multivalue --enable-reference-types \
    --enable-nontrapping-float-to-int --enable-simd -o pkg/app_bg.wasm pkg/app_bg.wasm
  ```
- **Pre-initialization (`wizer` / `wasmtime wizer`):** only on isolated sub-modules — inflates the downloaded `Data` section and **rejects** modules importing `WebAssembly.Memory` (e.g., shared memory / `wasm32-wasip1-threads`), `Table`, `Global`, or `externref`.

## 4. Allocators & Distribution

- **`dlmalloc` (default):** solid general baseline, but `GlobalDlmalloc` on `wasm32-unknown-unknown` has no lock (`dlmalloc-rs#43`), reinforcing `panic = "abort"`.
- **`talc`:** fast `no_std` allocator; prefer default `WasmGrowAndExtend` over `WasmGrowAndClaim` (`talc#51` can retain 2–10× linear memory in long-lived workers — always measure peak linear memory across repeated runs).
- **`wasmalloc`:** pure-Rust mimalloc-v3 design with Kani proofs; single-threaded only (**refuses `+atomics`**), needs `lto = "thin"`/`"fat"`, slower on repeated `Vec` doubling `< 40 KiB` without `with_capacity`.
- **`bumpalo`:** `#![no_std]` bump arena with O(1) `reset()` for per-frame scratch buffers.
- **Never use `wee_alloc`** (unmaintained, leaks memory).
- **HTTP delivery:** pre-compress with Brotli (`.br`) or Zstandard (`.zst`), serve hashed assets with `Cache-Control: public, max-age=31536000, immutable`, and avoid Service Worker install-time precaching for multi-MB `.wasm` files (fetch and cache on demand via runtime Cache API).
