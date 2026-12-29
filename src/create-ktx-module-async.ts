import type {RisKtx2Module} from "../ris_ktx2.mjs";

/**
 * Options for {@link createKtxModuleAsync}. Also the WebAssembly part of
 * {@link Ktx2FactoryInitializeParams}.
 * @internal
 */
export interface KtxModuleOptions {

    /**
     * URL of `ris_ktx2.wasm` (or `ris_ktx2_mt.wasm` when {@link KtxModuleOptions.threaded} is `true`).
     * Relative URLs resolve against the page, like `fetch`.
     * Ignored when {@link KtxModuleOptions.wasmBinary} is set.
     *
     * Defaults to the file next to this package's module,
     * `new URL("ris_ktx2.wasm", import.meta.url)` (or `ris_ktx2_mt.wasm` when threaded).
     */
    wasmUrl?: string | URL;

    /** The bytes of `ris_ktx2.wasm` (or `ris_ktx2_mt.wasm`). Skips the fetch. */
    wasmBinary?: ArrayBuffer | Uint8Array;

    /**
     * Load the multi-threaded (`-pthread`) WebAssembly build (`ris_ktx2_mt.wasm`)
     * for multi-threaded Basis and ASTC encoding.
     *
     * Requires `SharedArrayBuffer`, so the host page must send
     * `Cross-Origin-Opener-Policy: same-origin` and
     * `Cross-Origin-Embedder-Policy: require-corp` headers in browsers.
     *
     * Defaults to `false` (single-threaded `ris_ktx2.wasm`).
     */
    threaded?: boolean;

    /** Any other Emscripten module option. It is merged last, so it can override the above. */
    [emscriptenOption: string]: unknown;
}

/** Reads `url` with `fetch`, or with `fs` for a `file:` URL in Node (where `fetch` does not support `file:`). */
async function readWasmBytes(url: string | URL): Promise<ArrayBuffer | Uint8Array> {
    const href = typeof url === "string" ? url : url.href;

    const nodeProcess = (globalThis as {process?: {versions?: {node?: string}; getBuiltinModule?: (id: string) => {readFileSync(path: URL): Uint8Array} | undefined}}).process;
    if (nodeProcess?.versions?.node && href.startsWith("file:")) {
        // No import of "node:fs": the browser build must not contain a Node import.
        const fs = nodeProcess.getBuiltinModule?.("fs");
        if (fs) {
            return fs.readFileSync(new URL(href));
        }
    }

    const response = await fetch(href);
    if (!response.ok) {
        throw new Error(`Failed to fetch ris_ktx2.wasm from "${href}": HTTP ${`${response.status} ${response.statusText}`.trim()}`);
    }
    return await response.arrayBuffer();
}

/**
 * Loads a new instance of the `ris_ktx2` Emscripten module.
 *
 * Most code should call {@link Ktx2Factory.initializeAsync} instead, which
 * calls this function once per realm and caches the result. This function
 * does not cache: every call creates a new module.
 *
 * It works in the browser on the main thread and in a dedicated or module
 * worker. It does not use `document` or `window`. The WebAssembly binary is a
 * separate file, `ris_ktx2.wasm` (or `ris_ktx2_mt.wasm` when `threaded: true`),
 * fetched from {@link KtxModuleOptions.wasmUrl} (by default the file next to
 * this module) unless you pass {@link KtxModuleOptions.wasmBinary}. The glue
 * code is the ES module `ris_ktx2.mjs` (or `ris_ktx2_mt.mjs`), loaded with
 * `import()`.
 *
 * A Content Security Policy must allow WebAssembly compilation
 * (`wasm-unsafe-eval`, or `unsafe-eval`) and fetching the wasm URL
 * (`connect-src`). It does not need `unsafe-eval` in `script-src`: `ris_ktx2`
 * is built with `-sDYNAMIC_EXECUTION=0`, so its Embind layer does not use
 * `new Function`.
 *
 * @param options - See {@link KtxModuleOptions}. Other keys are Emscripten
 * module options, merged after `wasmBinary`, so they can override it.
 * @returns The initialized `ris_ktx2` module.
 * @internal
 */
export async function createKtxModuleAsync(options: KtxModuleOptions = {}): Promise<RisKtx2Module> {
    const {wasmUrl, wasmBinary: providedBinary, threaded = false, ...emscriptenOptions} = options;
    const wasmFileName = threaded ? "ris_ktx2_mt.wasm" : "ris_ktx2.wasm";

    // 1. Load the WebAssembly binary. The literal `new URL(..., import.meta.url)` form is what bundlers
    //    (Vite, webpack, Rollup) recognise and turn into an emitted asset.
    //    `import.meta.url` is undefined when this module is bundled as an IIFE, which cannot resolve a URL next to
    //    itself. `new URL(...)` would then fail with a bare "Invalid URL", so say what to do instead.
    if (!providedBinary && !wasmUrl && !import.meta.url) {
        throw new Error(
            `ris_ktx2: import.meta.url is unavailable (e.g. an IIFE bundle), so ${wasmFileName} cannot be located. ` +
            "Pass wasmUrl or wasmBinary to initializeAsync.");
    }
    const defaultWasmUrl = threaded
        ? new URL("../ris_ktx2_mt.wasm", import.meta.url)
        : new URL("../ris_ktx2.wasm", import.meta.url);
    const wasmBinary = providedBinary
        ?? await readWasmBytes(wasmUrl ?? defaultWasmUrl);

    // 2. Load the ES module glue compiled from ris-ktx2-cpp.
    const {default: createRisKtx2Module} = threaded
        ? await import("../ris_ktx2_mt.mjs")
        : await import("../ris_ktx2.mjs");

    // 3. Instantiate. Emscripten 7.0.5 ignores `Module.wasmBinary`, so hand the bytes over through
    //    `instantiateWasm`, which skips Emscripten's own fetch/locateFile path.
    return await createRisKtx2Module({
        instantiateWasm: (imports: WebAssembly.Imports, successCallback: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void) => {
            WebAssembly.instantiate(wasmBinary as BufferSource, imports).then((output) => successCallback(output.instance, output.module));
            return {};
        },
        ...emscriptenOptions,
    });
}
