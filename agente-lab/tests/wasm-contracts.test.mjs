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
