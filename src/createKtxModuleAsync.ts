/**
 * Options for {@link createKtxModuleAsync}. Also the WebAssembly part of
 * {@link IKtx2FactoryInitializeParams}.
 * @internal
 */
export interface KtxModuleOptions {

    /**
     * URL of `libktx.wasm`. Relative URLs resolve against the page, like `fetch`.
     * Ignored when {@link KtxModuleOptions.wasmBinary} is set.
     *
     * Defaults to the file next to this package's module,
     * `new URL("libktx.wasm", import.meta.url)`.
     */
    wasmUrl?: string | URL;

    /** The bytes of `libktx.wasm`. Skips the fetch. */
    wasmBinary?: ArrayBuffer | Uint8Array;

    /** Any other Emscripten module option. It is merged last, so it can override the above. */
    [emscriptenOption: string]: unknown;
}

/** Reads `url` with `fetch`, or with `fs` for a `file:` URL in Node (where `fetch` does not support `file:`). */
async function readWasmBytes(url: string | URL): Promise<ArrayBuffer | Uint8Array> {
    const href = typeof url === "string" ? url : url.href;

    const nodeProcess = (globalThis as {process?: {versions?: {node?: string}; getBuiltinModule?: (id: string) => any}}).process;
    if (nodeProcess?.versions?.node && href.startsWith("file:")) {
        // No import of "node:fs": the browser build must not contain a Node import.
        const fs = nodeProcess.getBuiltinModule?.("fs");
        if (fs) {
            return fs.readFileSync(new URL(href));
        }
    }

    const response = await fetch(href);
    if (!response.ok) {
        throw new Error(`Failed to fetch libktx.wasm from "${href}": HTTP ${`${response.status} ${response.statusText}`.trim()}`);
    }
    return await response.arrayBuffer();
}

/**
 * Loads a new instance of the libktx Emscripten module.
 *
 * Most code should call {@link Ktx2Factory.initializeAsync} instead, which
 * calls this function once per realm and caches the result. This function
 * does not cache: every call creates a new module.
 *
 * It works in the browser on the main thread and in a dedicated or module
 * worker. It does not use `document` or `window`. The WebAssembly binary is a
 * separate file, `libktx.wasm`, fetched from {@link KtxModuleOptions.wasmUrl}
 * (by default the file next to this module) unless you pass
 * {@link KtxModuleOptions.wasmBinary}. The glue code is the ES module
 * `libktx.mjs`, loaded with `import()`.
 *
 * A Content Security Policy must allow WebAssembly compilation
 * (`wasm-unsafe-eval`, or `unsafe-eval`) and fetching the wasm URL
 * (`connect-src`). It does not need `unsafe-eval` in `script-src`: libktx is
 * built with `-sDYNAMIC_EXECUTION=0` (see `scripts/build-libktx.sh`), so its
 * Embind layer no longer uses `new Function`.
 *
 * @param options - See {@link KtxModuleOptions}. Other keys are Emscripten
 * module options, merged after `wasmBinary`, so they can override it.
 * @returns The initialized libktx module. It is untyped and its API belongs
 * to libktx, not to this package.
 * @internal
 */
export async function createKtxModuleAsync(options: KtxModuleOptions = {}): Promise<any> {
    const {wasmUrl, wasmBinary: providedBinary, ...emscriptenOptions} = options;

    // 1. Load the WebAssembly binary. The literal `new URL(..., import.meta.url)` form is what bundlers
    //    (Vite, webpack, Rollup) recognise and turn into an emitted asset.
    //    `import.meta.url` is undefined when this module is bundled as an IIFE, which cannot resolve a URL next to
    //    itself. `new URL(...)` would then fail with a bare "Invalid URL", so say what to do instead.
    if (!providedBinary && !wasmUrl && !import.meta.url) {
        throw new Error(
            "libktx: import.meta.url is unavailable (e.g. an IIFE bundle), so libktx.wasm cannot be located. " +
            "Pass wasmUrl or wasmBinary to initializeAsync.");
    }
    const wasmBinary = providedBinary
        ?? await readWasmBytes(wasmUrl ?? new URL("../libktx.wasm", import.meta.url));

    // 2. Load the JS glue, an ES module generated from libktx.js (see scripts/make-libktx-module.mjs).
    const {default: LIBKTX} = await import("../libktx.mjs");

    return LIBKTX({
        wasmBinary,
        ...emscriptenOptions,
    });
}
