/**
 * Smoke tests de contratos JS/Wasm com fixtures (Node.js 18+, sem dependências).
 * Wasm e UTF-8 usam as primitivas reais. Worker, Canvas, armazenamento, locks e
 * GPU são modelos; a suíte não certifica integração nem compatibilidade de navegador.
 *
 * Alvo no repositório onlyMeOrg/toolBox:
 *   agente-lab/tests/wasm-contracts.test.mjs
 *
 * Execução:
 *   node --test agente-lab/tests/wasm-contracts.test.mjs
 */

import test from "node:test";
import assert from "node:assert/strict";

// ---------------------------------------------------------------------------
// 1. Memória Linear Zero-Copy: memory.grow() detachment + swap + alinhamento + .free()
// ---------------------------------------------------------------------------
test("1. Rebuild zero-copy views after growth and swap; honor alignment and release", () => {
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 4 });
  let frontOffset = 64;
  let backOffset = 1024;
  let len = 4;
  let freed = false;

  const pipeline = {
    resize(nextLen) {
      if (nextLen > len) {
        memory.grow(1); // Desanexa o ArrayBuffer anterior
        len = nextLen;
      }
    },
    stepAndSwap(dt) {
      const dst = new Float32Array(memory.buffer, backOffset, len);
      for (let i = 0; i < len; i++) dst[i] = dt * (i + 1);
      [frontOffset, backOffset] = [backOffset, frontOffset];
    },
    frontPtr: () => frontOffset,
    frontLen: () => len,
    free: () => {
      freed = true;
    },
  };

  function runFrame(dt, nextCount) {
    if (nextCount !== undefined) pipeline.resize(nextCount);
    pipeline.stepAndSwap(dt);
    // Reobter memory.buffer, ptr e len imediatamente antes de construir a view
    return new Float32Array(memory.buffer, pipeline.frontPtr(), pipeline.frontLen());
  }

  const v1 = runFrame(1.5);
  assert.equal(v1.length, 4);
  assert.equal(v1[0], 1.5);

  const v2 = runFrame(2.0, 8); // Dispara memory.grow() + swap de ponteiro
  assert.equal(v1.buffer.byteLength, 0, "ArrayBuffer antigo deve estar detached após memory.grow()");
  assert.equal(v2.length, 8);
  assert.equal(v2[0], 2.0);
  assert.equal(v2[7], 16.0);

  // O intervalo cabe no buffer atual; só o desalinhamento deve falhar.
  const currentOffset = pipeline.frontPtr();
  assert.doesNotThrow(() => new Float32Array(memory.buffer, currentOffset + 4, 4));
  assert.throws(() => new Float32Array(memory.buffer, currentOffset + 2, 4), RangeError);

  pipeline.free();
  assert.equal(freed, true);
});

// ---------------------------------------------------------------------------
// 2. Worker: onmessage síncrono top-level + fallback MIME + detecção de HTML 404 (<!DO)
// ---------------------------------------------------------------------------
test("2. Worker fixture registers early, shares Wasm init and rejects HTML fallback", async () => {
  function assertWasmMagicBytes(bytes, url) {
    const header = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength));
    const isWasm =
      header.length === 4 &&
      header[0] === 0x00 &&
      header[1] === 0x61 &&
      header[2] === 0x73 &&
      header[3] === 0x6d;

    if (!isWasm) {
      const ascii = String.fromCharCode(...header);
      throw new Error(`Payload inválido em ${url}: esperado '\\0asm', recebido '${ascii}'`);
    }
  }

  const html404 = new TextEncoder().encode("<!DOCTYPE html><html></html>").buffer;
  const text404 = new TextEncoder().encode("Not Found").buffer;
  assert.throws(() => assertWasmMagicBytes(html404, "/app.wasm"), /recebido '<!DO'/);
  assert.throws(() => assertWasmMagicBytes(text404, "/app.wasm"), /recebido 'Not '/);

  const validWasm = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]).buffer;
  let initCount = 0;
  let readyPromise = null;

  async function initWithMimeFallback(response) {
    if (response.headers.get("content-type") === "application/wasm") {
      const { module } = await WebAssembly.instantiateStreaming(response);
      return { mode: "streaming", module };
    }
    const bytes = await response.arrayBuffer();
    assertWasmMagicBytes(bytes, "/pkg/app_bg.wasm");
    const { module } = await WebAssembly.instantiate(bytes);
    return { mode: "arrayBuffer", module };
  }

  function ensureInit() {
    if (!readyPromise) {
      initCount += 1;
      const response = new Response(validWasm, {
        headers: { "content-type": "application/octet-stream" },
      });
      readyPromise = initWithMimeFallback(response);
    }
    return readyPromise;
  }

  const worker = { onmessage: null };
  worker.onmessage = async ({ data }) => {
    const boot = await ensureInit();
    assert.ok(boot.module instanceof WebAssembly.Module);
    return { input: data, mode: boot.mode };
  };

  assert.equal(typeof worker.onmessage, "function");
  const outputs = await Promise.all([
    worker.onmessage({ data: "msg-1" }),
    worker.onmessage({ data: "msg-2" }),
  ]);
  assert.equal(initCount, 1, "init() deve executar apenas uma vez mesmo com mensagens precoces");
  assert.deepEqual(outputs, [
    { input: "msg-1", mode: "arrayBuffer" },
    { input: "msg-2", mode: "arrayBuffer" },
  ]);
  const streamed = await initWithMimeFallback(new Response(validWasm, {
    headers: { "content-type": "application/wasm" },
  }));
  assert.equal(streamed.mode, "streaming");
  assert.ok(streamed.module instanceof WebAssembly.Module);
  await assert.rejects(initWithMimeFallback(new Response(html404, {
    status: 404,
    headers: { "content-type": "text/html" },
  })), /recebido '<!DO'/);
});

// ---------------------------------------------------------------------------
// 3. Mobile High-DPI: devicePixelContentBoxSize, cap DPR 2.0 / 4096px, visualViewport, predicted <= 3
// ---------------------------------------------------------------------------
test("3. Canvas fixture caps DPR and size, tracks viewport overlap and limits predictions", () => {
  const MAX_DPR = 2.0;
  const MAX_CANVAS_PX = 4096;

  function computeCanvasPixels(entry, devicePixelRatio) {
    let width;
    let height;
    if (entry.devicePixelContentBoxSize?.[0]) {
      width = entry.devicePixelContentBoxSize[0].inlineSize;
      height = entry.devicePixelContentBoxSize[0].blockSize;
    } else {
      const dpr = Math.min(devicePixelRatio || 1, MAX_DPR);
      const box = entry.contentBoxSize[0];
      width = Math.round(box.inlineSize * dpr);
      height = Math.round(box.blockSize * dpr);
    }
    return {
      width: Math.min(Math.max(1, width), MAX_CANVAS_PX),
      height: Math.min(Math.max(1, height), MAX_CANVAS_PX),
    };
  }

  const safariDims = computeCanvasPixels(
    { contentBoxSize: [{ inlineSize: 2500, blockSize: 1200 }] },
    3.0
  );
  assert.deepEqual(safariDims, { width: 4096, height: 2400 });

  const chromeDims = computeCanvasPixels(
    { devicePixelContentBoxSize: [{ inlineSize: 1170, blockSize: 2532 }] },
    3.0
  );
  assert.deepEqual(chromeDims, { width: 1170, height: 2532 });

  const computeOccludedBottom = (innerHeight, vv) =>
    Math.max(0, innerHeight - vv.height - vv.offsetTop);
  assert.equal(computeOccludedBottom(844, { height: 500, offsetTop: 24 }), 320);
  assert.equal(computeOccludedBottom(844, { height: 844, offsetTop: 0 }), 0);

  const rawPredicted = [1, 2, 3, 4, 5, 6];
  const cappedPredicted = rawPredicted.slice(0, 3);
  assert.deepEqual(cappedPredicted, [1, 2, 3]);
});

// ---------------------------------------------------------------------------
// 4. Persistência Local-First: fallback Safari Privado (try/catch) + BFCache (pagehide/pageshow)
// ---------------------------------------------------------------------------
test("4. Storage fixture falls back and resumes only on BFCache restore", async () => {
  async function initStorageTier(openOpfs, openIndexedDb) {
    try {
      await openOpfs();
      return "opfs-sahpool";
    } catch {
      try {
        await openIndexedDb();
        return "indexeddb-fallback";
      } catch {
        return "memory-fallback";
      }
    }
  }

  const tier = await initStorageTier(
    async () => {
      throw new DOMException("Private browsing restricts OPFS", "SecurityError");
    },
    async () => "idb-ready"
  );
  assert.equal(tier, "indexeddb-fallback");

  const lifecycleEvents = [];
  const onPageHide = () => lifecycleEvents.push("suspend-handles-and-locks");
  const onPageShow = (event) => {
    if (event.persisted) lifecycleEvents.push("resume-handles-and-locks");
  };

  onPageHide();
  onPageShow({ persisted: false });
  onPageShow({ persisted: true });
  assert.deepEqual(lifecycleEvents, [
    "suspend-handles-and-locks",
    "resume-handles-and-locks",
  ]);
});

// ---------------------------------------------------------------------------
// 5. Multi-aba: modelo de transferência de liderança ao liberar o lock
// ---------------------------------------------------------------------------
test("5. Lock fixture hands off leadership only after release", async () => {
  const queue = [];
  let locked = false;

  const mockLocks = {
    request(_name, _options, callback) {
      return new Promise((resolve) => {
        const acquire = async () => {
          locked = true;
          try {
            await callback();
          } finally {
            locked = false;
            const next = queue.shift();
            if (next) next();
            resolve();
          }
        };
        if (!locked) acquire();
        else queue.push(acquire);
      });
    },
  };

  let activeLeader = null;
  let releaseTab1 = null;
  let releaseTab2 = null;
  const log = [];

  const tab1 = mockLocks.request("opfs-leader", { mode: "exclusive" }, async () => {
    activeLeader = "tab-1";
    log.push("tab-1:acquired");
    await new Promise((r) => {
      releaseTab1 = r;
    });
    log.push("tab-1:closed-opfs-and-released");
  });

  const tab2 = mockLocks.request("opfs-leader", { mode: "exclusive" }, async () => {
    activeLeader = "tab-2";
    log.push("tab-2:promoted");
    await new Promise((r) => {
      releaseTab2 = r;
    });
    log.push("tab-2:released");
  });

  assert.equal(activeLeader, "tab-1");

  releaseTab1();
  await tab1;
  assert.equal(activeLeader, "tab-2");

  releaseTab2();
  await tab2;
  assert.deepEqual(log, [
    "tab-1:acquired",
    "tab-1:closed-opfs-and-released",
    "tab-2:promoted",
    "tab-2:released",
  ]);
});

// ---------------------------------------------------------------------------
// 6. OPFS: tratamento explícito de NoModificationAllowedError em acesso concorrente
// ---------------------------------------------------------------------------
test("6. OPFS fixture routes a contended handle to the follower", async () => {
  let fileLocked = false;

  const mockFileHandle = {
    async createSyncAccessHandle({ mode = "readwrite" } = {}) {
      if (mode === "readwrite" && fileLocked) {
        throw new DOMException(
          "Access handle already open in another worker/tab",
          "NoModificationAllowedError"
        );
      }
      if (mode === "readwrite") fileLocked = true;
      return {
        close() {
          if (mode === "readwrite") fileLocked = false;
        },
      };
    },
  };

  const leaderHandle = await mockFileHandle.createSyncAccessHandle({ mode: "readwrite" });

  async function openOrRouteToFollower() {
    try {
      const h = await mockFileHandle.createSyncAccessHandle({ mode: "readwrite" });
      return { role: "leader", handle: h };
    } catch (err) {
      if (err instanceof DOMException && err.name === "NoModificationAllowedError") {
        return { role: "follower-rpc", handle: null };
      }
      throw err;
    }
  }

  const secondTab = await openOrRouteToFollower();
  assert.equal(secondTab.role, "follower-rpc");

  leaderHandle.close();
  const afterClose = await openOrRouteToFollower();
  assert.equal(afterClose.role, "leader");
  afterClose.handle.close();
});

// ---------------------------------------------------------------------------
// 7. Payloads Massivos: TextEncoder.encodeInto sobrevivendo a resize / memory.grow()
// ---------------------------------------------------------------------------
test("7. encodeInto writes UTF-8 directly to grown Wasm memory", () => {
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 4 });
  const ptr = 128;
  let cap = 32;

  function prepareTextBuf(requiredBytes) {
    if (cap < requiredBytes) {
      memory.grow(1); // Desanexa views anteriores
      cap = requiredBytes;
    }
    return ptr;
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const payload = "Ação local-first 🚀 — UTF-8 multi-byte ".repeat(40);
  const maxBytes = payload.length * 3; // Pior caso UTF-16 -> UTF-8

  const priorBuffer = memory.buffer;
  const freshPtr = prepareTextBuf(maxBytes);
  assert.equal(priorBuffer.byteLength, 0);
  const dst = new Uint8Array(memory.buffer, freshPtr, cap);
  const { read, written } = encoder.encodeInto(payload, dst);

  assert.equal(read, payload.length);
  assert.ok(written > payload.length, "Caracteres acentuados/emoji ocupam >1 byte em UTF-8");
  const roundTrip = decoder.decode(new Uint8Array(memory.buffer, freshPtr, written));
  assert.equal(roundTrip, payload);
});

// ---------------------------------------------------------------------------
// 8. Divergência GPU Mobile (miniquad#633): invalidação determinística de handles após Drop/delete
// ---------------------------------------------------------------------------
test("8. GPU resource fixture rejects handles from a previous generation", () => {
  class GenerationalResourceTable {
    #slots = [];
    #freeList = [];

    create(resource) {
      if (this.#freeList.length > 0) {
        const index = this.#freeList.pop();
        const slot = this.#slots[index];
        slot.resource = resource;
        slot.alive = true;
        return { index, gen: slot.gen };
      }
      const index = this.#slots.length;
      this.#slots.push({ resource, gen: 1, alive: true });
      return { index, gen: 1 };
    }

    get(handle) {
      const slot = this.#slots[handle.index];
      if (!slot || !slot.alive || slot.gen !== handle.gen) {
        throw new Error(
          `Use-after-free de handle GPU detectado (index=${handle.index}, gen=${handle.gen})`
        );
      }
      return slot.resource;
    }

    destroy(handle) {
      const slot = this.#slots[handle.index];
      if (!slot || !slot.alive || slot.gen !== handle.gen) {
        throw new Error(`Double-free ou handle inválido (index=${handle.index}, gen=${handle.gen})`);
      }
      slot.resource = null;
      slot.alive = false;
      slot.gen += 1; // Invalida permanentemente qualquer referência antiga
      this.#freeList.push(handle.index);
    }
  }

  const textures = new GenerationalResourceTable();
  const h1 = textures.create({ label: "tile-atlas-v1" });
  assert.equal(textures.get(h1).label, "tile-atlas-v1");

  textures.destroy(h1);
  assert.throws(() => textures.get(h1), /Use-after-free/);
  assert.throws(() => textures.destroy(h1), /Double-free/);

  const h2 = textures.create({ label: "tile-atlas-v2" });
  assert.equal(h2.index, h1.index);
  assert.notEqual(h2.gen, h1.gen);
  assert.throws(() => textures.destroy(h1), /Double-free ou handle inválido/);
  assert.equal(textures.get(h2).label, "tile-atlas-v2");
  assert.throws(() => textures.get(h1), /Use-after-free/);
});

// ---------------------------------------------------------------------------
// 9. Streaming OPFS: pré-checagem estimate()/QuotaExceededError + limpeza determinística em pagehide
// ---------------------------------------------------------------------------
test("9. OPFS streaming checks quota, handles QuotaExceededError and releases all resources on pagehide", async () => {
  async function preflightQuota(storage, requiredBytes, headroomRatio = 0.8) {
    try {
      const { quota = 0, usage = 0 } = await storage.estimate();
      const available = Math.max(0, quota - usage);
      const budget = Math.floor(available * headroomRatio);
      if (requiredBytes > budget) {
        throw new DOMException(
          `Insufficient storage budget: need ${requiredBytes}, budget ${budget}`,
          "QuotaExceededError"
        );
      }
      return { ok: true, available, budget };
    } catch (err) {
      // Origem opaca (ex.: sandbox iframe / arquivo local) dispara TypeError em estimate().
      if (err instanceof TypeError) {
        return { ok: false, fallback: "memory-bounded" };
      }
      throw err;
    }
  }

  // WebKit WKWebView (~15% de cota) recusando arquivo multi-GB antes de abrir stream.
  await assert.rejects(
    preflightQuota({ estimate: async () => ({ quota: 500_000_000, usage: 200_000_000 }) }, 300_000_000),
    (err) => err instanceof DOMException && err.name === "QuotaExceededError"
  );

  // Origem opaca degrada para modo limitado em memória em vez de travar.
  const opaque = await preflightQuota(
    { estimate: async () => { throw new TypeError("Opaque origin"); } },
    1024
  );
  assert.deepEqual(opaque, { ok: false, fallback: "memory-bounded" });

  // Ciclo de vida completo: stream + FileSystemSyncAccessHandle + Web Lock liberados em pagehide.
  const state = { openHandles: 0, activeStreams: 0, activeLocks: 0, abortedReason: null };
  let activeController = null;
  let activeHandle = null;
  let releaseLock = null;
  const events = [];

  async function startStreamingSession(storage, totalBytes, writeChunk) {
    await preflightQuota(storage, totalBytes);
    state.activeLocks += 1;
    releaseLock = () => {
      if (state.activeLocks > 0) {
        state.activeLocks -= 1;
        events.push("lock:released");
      }
    };
    state.openHandles += 1;
    activeHandle = {
      closed: false,
      close() {
        if (!this.closed) {
          this.closed = true;
          state.openHandles -= 1;
          events.push("handle:closed");
        }
      },
    };
    activeController = new AbortController();
    state.activeStreams += 1;

    try {
      await writeChunk(activeController.signal, activeHandle);
    } catch (err) {
      if (err instanceof DOMException && err.name === "QuotaExceededError") {
        events.push("stream:quota-exceeded");
      }
      throw err;
    } finally {
      state.activeStreams = Math.max(0, state.activeStreams - 1);
      activeHandle?.close();
      activeHandle = null;
      releaseLock?.();
      releaseLock = null;
      activeController = null;
    }
  }

  function onPageHide() {
    if (activeController && !activeController.signal.aborted) {
      state.abortedReason = "pagehide";
      activeController.abort(new DOMException("Page hidden (BFCache)", "AbortError"));
      events.push("stream:aborted");
    }
    if (activeHandle && !activeHandle.closed) {
      activeHandle.close();
    }
    if (releaseLock) {
      releaseLock();
      releaseLock = null;
    }
  }

  function onPageShow(evt) {
    if (evt.persisted) events.push("session:resume-from-bfcache");
  }

  const healthyStorage = { estimate: async () => ({ quota: 10_000_000, usage: 1_000_000 }) };

  // Cenário A: pagehide interrompe stream em andamento e fecha handle + lock sem vazamentos.
  let markStarted;
  const streamStarted = new Promise((resolve) => {
    markStarted = resolve;
  });
  const inflight = startStreamingSession(healthyStorage, 1024, (signal) => new Promise((_res, rej) => {
    markStarted();
    signal.addEventListener("abort", () => rej(signal.reason), { once: true });
  }));
  await streamStarted;
  assert.equal(state.openHandles, 1);
  assert.equal(state.activeStreams, 1);
  assert.equal(state.activeLocks, 1);

  onPageHide();
  await assert.rejects(inflight, (err) => err instanceof DOMException && err.name === "AbortError");
  assert.equal(state.openHandles, 0);
  assert.equal(state.activeStreams, 0);
  assert.equal(state.activeLocks, 0);
  assert.equal(state.abortedReason, "pagehide");

  onPageShow({ persisted: false });
  onPageShow({ persisted: true });
  assert.deepEqual(events, [
    "stream:aborted",
    "handle:closed",
    "lock:released",
    "session:resume-from-bfcache",
  ]);

  // Cenário B: QuotaExceededError durante escrita libera handle e lock no finally.
  await assert.rejects(
    startStreamingSession(healthyStorage, 1024, async () => {
      throw new DOMException("Disk full mid-stream", "QuotaExceededError");
    }),
    (err) => err instanceof DOMException && err.name === "QuotaExceededError"
  );
  assert.equal(state.openHandles, 0);
  assert.equal(state.activeStreams, 0);
  assert.equal(state.activeLocks, 0);
  assert.ok(events.includes("stream:quota-exceeded"));
});

// ---------------------------------------------------------------------------
// 10. Web Locks (LockManager.request): proibir steal em OPFS, prefixo "-" e combinações inválidas
// ---------------------------------------------------------------------------
test("10. LockManager fixture enforces MDN NotSupportedError and OPFS no-steal contracts", async () => {
  const held = new Set();

  async function requestOpfsLock(name, options, callback) {
    const { mode = "exclusive", ifAvailable = false, steal = false, signal } = options ?? {};
    // Spec Web Locks: nomes com prefixo "-" são reservados e lançam NotSupportedError.
    if (typeof name !== "string" || name.startsWith("-")) {
      throw new DOMException(`Reserved lock name: ${name}`, "NotSupportedError");
    }
    // Em OPFS, steal: true quebra exclusividade enquanto o detentor anterior ainda escreve.
    if (steal) {
      throw new DOMException("steal: true is forbidden for OPFS locks", "NotSupportedError");
    }
    if ((steal && ifAvailable) || (signal && (steal || ifAvailable))) {
      throw new DOMException("Invalid LockManager option combination", "NotSupportedError");
    }
    if (signal?.aborted) {
      throw new DOMException("Lock request aborted", "AbortError");
    }
    if (held.has(name)) {
      if (ifAvailable) return callback(null);
      throw new DOMException("Contended lock in sync fixture", "AbortError");
    }
    held.add(name);
    try {
      return await callback({ name, mode });
    } finally {
      held.delete(name);
    }
  }

  await assert.rejects(
    requestOpfsLock("-reserved", { mode: "exclusive" }, () => {}),
    (err) => err instanceof DOMException && err.name === "NotSupportedError"
  );
  await assert.rejects(
    requestOpfsLock("opfs-db", { steal: true }, () => {}),
    (err) => err instanceof DOMException && err.name === "NotSupportedError"
  );
  const controller = new AbortController();
  await assert.rejects(
    requestOpfsLock("opfs-db", { ifAvailable: true, signal: controller.signal }, () => {}),
    (err) => err instanceof DOMException && err.name === "NotSupportedError"
  );

  // ifAvailable retorna null quando o lock já está ocupado, sem deadlock.
  const nested = await requestOpfsLock("opfs-db", { mode: "exclusive" }, async (lock) => {
    assert.equal(lock.name, "opfs-db");
    return requestOpfsLock("opfs-db", { ifAvailable: true }, (second) => second);
  });
  assert.equal(nested, null);

  controller.abort();
  await assert.rejects(
    requestOpfsLock("opfs-db", { signal: controller.signal }, () => {}),
    (err) => err instanceof DOMException && err.name === "AbortError"
  );
});

// ---------------------------------------------------------------------------
// 11. AudioWorklet: WebAssembly.Module via processorOptions, escopo isolado e zero-fill (cpal)
// ---------------------------------------------------------------------------
test("11. AudioWorklet fixture transfers Module via processorOptions, avoids TextEncoder/Performance and zero-fills", async () => {
  const minimalWasm = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
  const compiledModule = await WebAssembly.compile(minimalWasm);

  // Chromium #40855462: enviar WebAssembly.Module via AudioWorkletNode.port falha; usar processorOptions.
  function createMockWorkletNode({ processorOptions } = {}) {
    const initModule = processorOptions?.wasmModule;
    if (!(initModule instanceof WebAssembly.Module)) {
      throw new TypeError("WebAssembly.Module must be supplied via processorOptions");
    }
    return {
      wasmModule: initModule,
      port: {
        postMessage(msg) {
          if (msg instanceof WebAssembly.Module || msg?.wasmModule instanceof WebAssembly.Module) {
            throw new DOMException(
              "Chromium #40855462: do not post WebAssembly.Module via AudioWorkletNode.port",
              "DataCloneError"
            );
          }
          return true;
        },
      },
    };
  }

  assert.throws(() => createMockWorkletNode({}), TypeError);
  const node = createMockWorkletNode({ processorOptions: { wasmModule: compiledModule } });
  assert.ok(node.wasmModule instanceof WebAssembly.Module);
  assert.throws(
    () => node.port.postMessage({ wasmModule: compiledModule }),
    (err) => err instanceof DOMException && err.name === "DataCloneError"
  );
  assert.equal(node.port.postMessage({ type: "set-gain", value: 0.5 }), true);

  // Firefox #1826432 (sem TextEncoder/TextDecoder) + web-time (sem Performance) + cpal zero-fill.
  function runIsolatedAudioQuantum(scope, output, renderFrames) {
    if (scope.TextEncoder !== undefined || scope.TextDecoder !== undefined || scope.Performance !== undefined) {
      throw new Error("Fixture must simulate isolated AudioWorkletGlobalScope");
    }
    const produced = Math.min(renderFrames(output), output.length);
    if (produced < output.length) {
      output.fill(0, produced); // Evita stale audio quando o callback preenche parcialmente o buffer.
    }
    return { produced, sampleClock: scope.currentFrame + output.length };
  }

  const workletScope = {
    TextEncoder: undefined,
    TextDecoder: undefined,
    Performance: undefined,
    currentFrame: 256,
  };
  const out = new Float32Array(128).fill(0.99); // Simula lixo/áudio anterior no buffer.
  const stats = runIsolatedAudioQuantum(workletScope, out, (buf) => {
    for (let i = 0; i < 64; i++) buf[i] = 0.25;
    return 64;
  });
  assert.equal(stats.produced, 64);
  assert.equal(stats.sampleClock, 384);
  assert.equal(out[0], 0.25);
  assert.equal(out[63], 0.25);
  assert.equal(out[64], 0);
  assert.equal(out[127], 0);
});

// ---------------------------------------------------------------------------
// 12. OffscreenCanvas getContextAttributes() + WebGPU fallback/drift + BufferView drop (wgpu v31)
// ---------------------------------------------------------------------------
test("12. Canvas/WebGPU fixture verifies effective attributes, adapter fallback and BufferView lifecycle", async () => {
  // Navegadores podem ignorar silenciosamente desynchronized/alpha; ler atributos efetivos.
  const mockCanvas = {
    getContext(_kind, requested) {
      return {
        getContextAttributes: () => ({
          alpha: requested.alpha ?? true,
          desynchronized: false, // Ignorado pelo compositor mobile.
          willReadFrequently: Boolean(requested.willReadFrequently),
        }),
      };
    },
  };
  const ctx = mockCanvas.getContext("2d", {
    alpha: false,
    desynchronized: true,
    willReadFrequently: true,
  });
  const effective = ctx.getContextAttributes();
  assert.equal(effective.alpha, false);
  assert.equal(effective.desynchronized, false);
  assert.equal(effective.willReadFrequently, true);

  // wgpu v30 / pixels#422: requestAdapter() === null ou drift de limites degrada para fallback.
  async function initGraphicsBackend(gpu) {
    const adapter = await gpu?.requestAdapter?.();
    if (!adapter) return { backend: "webgl2-fallback", reason: "no-adapter" };
    try {
      const device = await adapter.requestDevice({ requiredLimits: adapter.downlevelLimits });
      return { backend: "webgpu", device };
    } catch {
      return { backend: "webgl2-fallback", reason: "limit-drift" };
    }
  }

  assert.deepEqual(
    await initGraphicsBackend({ requestAdapter: async () => null }),
    { backend: "webgl2-fallback", reason: "no-adapter" }
  );
  assert.deepEqual(
    await initGraphicsBackend({
      requestAdapter: async () => ({
        downlevelLimits: { maxInterStageShaderComponents: 60 },
        requestDevice: async () => { throw new Error("Unsupported limit"); },
      }),
    }),
    { backend: "webgl2-fallback", reason: "limit-drift" }
  );

  // wgpu v31 #10307: BufferView vivo bloqueia unmap/submit/configure/destroy até drop explícito.
  function createStagingBuffer(byteLength) {
    const data = new Uint8Array(byteLength);
    let mapped = true;
    let activeViews = 0;
    const assertNoLiveViews = (op) => {
      if (activeViews > 0) {
        throw new Error(`Cannot ${op} while ${activeViews} BufferView(s) are alive`);
      }
    };
    return {
      getMappedRange() {
        if (!mapped) throw new Error("Buffer is not mapped");
        activeViews += 1;
        let dropped = false;
        return {
          bytes: data,
          drop() {
            if (!dropped) {
              dropped = true;
              activeViews -= 1;
            }
          },
        };
      },
      unmap() {
        assertNoLiveViews("unmap");
        mapped = false;
      },
      submit() {
        assertNoLiveViews("Queue::submit");
        if (mapped) throw new Error("Buffer must be unmapped before Queue::submit");
      },
      destroy() {
        assertNoLiveViews("destroy");
      },
    };
  }

  const staging = createStagingBuffer(64);
  const view = staging.getMappedRange();
  view.bytes[0] = 42;
  assert.throws(() => staging.unmap(), /BufferView/);
  assert.throws(() => staging.submit(), /BufferView/);
  assert.throws(() => staging.destroy(), /BufferView/);

  view.drop();
  staging.unmap();
  assert.doesNotThrow(() => staging.submit());
  assert.doesNotThrow(() => staging.destroy());
});

// ---------------------------------------------------------------------------
// 13. Decoders binários: guarda anti-OOM (loro#1349) e anti-pinning de buffer pai (loro#1367)
// ---------------------------------------------------------------------------
test("13. Binary decoder rejects OOM length bombs before allocation and unpins small slices", () => {
  const MAX_ELEMENTS = 1_000_000;
  let allocations = 0;

  function decodeU32Packet(bytes) {
    if (bytes.byteLength < 4) throw new RangeError("Truncated header");
    const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const declaredCount = header.getUint32(0, true);
    const remainingBytes = bytes.byteLength - 4;
    if (declaredCount > MAX_ELEMENTS || declaredCount * 4 > remainingBytes) {
      throw new RangeError(
        `Invalid packet count=${declaredCount} for remainingBytes=${remainingBytes}`
      );
    }
    allocations += 1;
    const out = new Uint32Array(declaredCount);
    for (let i = 0; i < declaredCount; i++) {
      out[i] = header.getUint32(4 + i * 4, true);
    }
    return out;
  }

  // Bomba de alocação estilo loro#1349: 8 bytes reivindicando 250M elementos (~1 GiB).
  const bomb = new Uint8Array(8);
  new DataView(bomb.buffer).setUint32(0, 250_000_000, true);
  assert.throws(() => decodeU32Packet(bomb), RangeError);
  assert.equal(allocations, 0, "Nenhuma alocação pode ocorrer após header malformado");

  const valid = new Uint8Array(12);
  const dv = new DataView(valid.buffer);
  dv.setUint32(0, 2, true);
  dv.setUint32(4, 11, true);
  dv.setUint32(8, 22, true);
  assert.deepEqual(Array.from(decodeU32Packet(valid)), [11, 22]);
  assert.equal(allocations, 1);

  // loro#1367: copiar valores pequenos (<= 3 KiB) para fora do bloco pai evita pinning de 64 KiB.
  const SMALL_COPY_THRESHOLD = 3072;
  function extractRetainedValue(parentBlock, offset, length) {
    const view = parentBlock.subarray(offset, offset + length);
    return length <= SMALL_COPY_THRESHOLD ? view.slice() : view;
  }

  const parentBlock = new Uint8Array(65536);
  parentBlock.set([9, 8, 7, 6], 1024);
  const smallEntry = extractRetainedValue(parentBlock, 1024, 4);
  assert.deepEqual(Array.from(smallEntry), [9, 8, 7, 6]);
  assert.equal(
    smallEntry.buffer.byteLength,
    4,
    "Slice pequeno retido não deve manter referência ao ArrayBuffer de 64 KiB"
  );
});

// ---------------------------------------------------------------------------
// 14. JSPI: serialização obrigatória em pilha linear Wasm + restrições da spec (Table / JS frame)
// ---------------------------------------------------------------------------
test("14. JSPI serializes overlapping calls to avoid linear stack corruption and enforces spec traps", async () => {
  function createInstanceQueue() {
    let tail = Promise.resolve();
    return (fn) => {
      const run = tail.then(fn, fn);
      // Erros isolados não devem envenenar a fila para chamadas futuras.
      tail = run.then(() => {}, () => {});
      return run;
    };
  }

  // Validação independente da versão do Node: fila única impede intercalação e recupera de erro.
  const queue = createInstanceQueue();
  const order = [];
  const q1 = queue(async () => {
    order.push("start:1");
    await new Promise((r) => setTimeout(r, 15));
    order.push("end:1");
    return 1;
  });
  const q2 = queue(async () => {
    order.push("start:2");
    throw new Error("transient failure");
  });
  const q3 = queue(async () => {
    order.push("start:3");
    order.push("end:3");
    return 3;
  });
  assert.equal(await q1, 1);
  await assert.rejects(q2, /transient failure/);
  assert.equal(await q3, 3);
  assert.deepEqual(order, ["start:1", "end:1", "start:2", "start:3", "end:3"]);

  const hasNativeJspi =
    typeof WebAssembly.Suspending === "function" &&
    typeof WebAssembly.promising === "function";
  if (!hasNativeJspi) return;

  // Monta módulo Wasm v1 mínimo com $__stack_pointer (convenção LLVM/Rust) sem binário opaco.
  function buildJspiLinearStackModule() {
    const uLeb = (n) => {
      const out = [];
      let v = n >>> 0;
      do {
        let b = v & 0x7f;
        v >>>= 7;
        if (v !== 0) b |= 0x80;
        out.push(b);
      } while (v !== 0);
      return out;
    };
    const sLeb = (n) => {
      const out = [];
      let v = n | 0;
      for (;;) {
        const b = v & 0x7f;
        v >>= 7;
        if ((v === 0 && (b & 0x40) === 0) || (v === -1 && (b & 0x40) !== 0)) {
          out.push(b);
          return out;
        }
        out.push(b | 0x80);
      }
    };
    const vec = (items) => [...uLeb(items.length), ...items.flat()];
    const str = (s) => {
      const bytes = Array.from(new TextEncoder().encode(s));
      return [...uLeb(bytes.length), ...bytes];
    };
    const sec = (id, payload) => [id, ...uLeb(payload.length), ...payload];
    const body = (locals, expr) => {
      const content = [...vec(locals), ...expr, 0x0b];
      return [...uLeb(content.length), ...content];
    };

    const typeSec = sec(1, vec([
      [0x60, 1, 0x7f, 1, 0x7f],             // type 0: (i32) -> i32
      [0x60, 0, 1, 0x7f],                   // type 1: () -> i32
      [0x60, 3, 0x7f, 0x7f, 0x7f, 1, 0x7f], // type 2: (tag, delayMs, frameBytes) -> corrupted
    ]));
    const importSec = sec(2, vec([
      [...str("env"), ...str("suspend"), 0x00, 0x00],
      [...str("env"), ...str("reenter"), 0x00, 0x01],
    ]));
    const funcSec = sec(3, vec([[0x02], [0x01], [0x01]]));
    const memSec = sec(5, vec([[0x00, 0x01]])); // 1 página (64 KiB)
    const globalSec = sec(6, vec([
      [0x7f, 0x01, 0x41, ...sLeb(65536), 0x0b], // mut $sp = 65536
    ]));
    const exportSec = sec(7, vec([
      [...str("memory"), 0x02, 0x00],
      [...str("work"), 0x00, 0x02],
      [...str("call_via_js"), 0x00, 0x03],
      [...str("inner_suspend"), 0x00, 0x04],
    ]));

    // locals: 3=savedSp, 4=framePtr, 5=i, 6=corrupted
    const workExpr = [
      // Prólogo estilo LLVM/Rust: savedSp = $sp; framePtr = savedSp - frameBytes; $sp = framePtr
      0x23, 0x00, 0x22, 0x03, 0x20, 0x02, 0x6b, 0x22, 0x04, 0x24, 0x00,
      // Preenche o stack frame com `tag`
      0x41, 0x00, 0x21, 0x05,
      0x02, 0x40, 0x03, 0x40,
      0x20, 0x05, 0x20, 0x02, 0x4f, 0x0d, 0x01,
      0x20, 0x04, 0x20, 0x05, 0x6a, 0x20, 0x00, 0x3a, 0x00, 0x00,
      0x20, 0x05, 0x41, 0x01, 0x6a, 0x21, 0x05,
      0x0c, 0x00, 0x0b, 0x0b,
      // Suspende via import JSPI
      0x20, 0x01, 0x10, 0x00, 0x1a,
      // Verifica integridade do stack frame após retomar
      0x41, 0x00, 0x21, 0x05,
      0x41, 0x00, 0x21, 0x06,
      0x02, 0x40, 0x03, 0x40,
      0x20, 0x05, 0x20, 0x02, 0x4f, 0x0d, 0x01,
      0x20, 0x04, 0x20, 0x05, 0x6a, 0x2d, 0x00, 0x00,
      0x20, 0x00, 0x41, ...sLeb(255), 0x71, 0x47,
      0x04, 0x40,
      0x20, 0x06, 0x41, 0x01, 0x6a, 0x21, 0x06,
      0x0b,
      0x20, 0x05, 0x41, 0x01, 0x6a, 0x21, 0x05,
      0x0c, 0x00, 0x0b, 0x0b,
      // Epílogo estilo LLVM/Rust: restaura $sp = savedSp
      0x20, 0x03, 0x24, 0x00,
      0x20, 0x06,
    ];
    const codeSec = sec(10, vec([
      body([[4, 0x7f]], workExpr),
      body([], [0x10, 0x01]),
      body([], [0x41, 0x01, 0x10, 0x00]),
    ]));

    return new Uint8Array([
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
      ...typeSec, ...importSec, ...funcSec, ...memSec, ...globalSec, ...exportSec, ...codeSec,
    ]);
  }

  let exportsRef = null;
  const suspendingSleep = new WebAssembly.Suspending(
    (ms) => new Promise((resolve) => setTimeout(() => resolve(ms), ms))
  );
  const { instance } = await WebAssembly.instantiate(buildJspiLinearStackModule(), {
    env: {
      suspend: suspendingSleep,
      reenter: () => exportsRef.inner_suspend(),
    },
  });
  exportsRef = instance.exports;

  // 1) Sem serialização: A termina antes de B, restaura $sp acima do frame de B, e C sobrescreve B.
  const work = WebAssembly.promising(instance.exports.work);
  const pA = work(0xaa, 10, 1024);
  const pB = work(0xbb, 45, 1024);
  const corruptedA = await pA;
  const corruptedC = await work(0xcc, 5, 2048);
  const corruptedB = await pB;
  assert.equal(corruptedA, 0);
  assert.equal(corruptedC, 0);
  assert.equal(
    corruptedB,
    1024,
    "Sem fila única de Promises, chamadas JSPI sobrepostas corrompem silenciosamente a pilha linear"
  );

  // 2) Com fila única de Promises: zero corrupção na mesma sequência.
  const serialQueue = createInstanceQueue();
  const sA = serialQueue(() => work(0xaa, 10, 1024));
  const sB = serialQueue(() => work(0xbb, 45, 1024));
  const sC = serialQueue(() => work(0xcc, 5, 2048));
  assert.deepEqual(await Promise.all([sA, sB, sC]), [0, 0, 0]);

  // 3) Spec JSPI #41: WebAssembly.Suspending não pode entrar em WebAssembly.Table.
  const table = new WebAssembly.Table({ initial: 1, element: "anyfunc" });
  assert.throws(() => table.set(0, suspendingSleep), TypeError);

  // 4) Spec JSPI: suspender atravessando um frame JS intermediário dispara SuspendError.
  const viaJs = WebAssembly.promising(instance.exports.call_via_js);
  await assert.rejects(viaJs(), (err) => err.name === "SuspendError");
});
