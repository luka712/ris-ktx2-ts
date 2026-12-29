import {createKtxModuleAsync} from "./create-ktx-module-async";
import type {RisKtx2Module} from "../ris_ktx2.mjs";
import type {Ktx2Texture} from "./ktx2-texture";
import type {KtxTextureCreateInfo} from "./ktx-texture-create-info";
import {KtxCreateStorage} from "./ktx-create-storage";
import {KtxErrorCode} from "./ktx-error-code";
import {VkFormat} from "./vk-format";
import {Mapper} from "./mapper";
import {Ktx2TextureImpl} from "./ktx2-texture-impl";

/**
 * Parameters used to initialize the KTX2 factory.
 */
export interface Ktx2FactoryInitializeParams {

    /**
     * An existing WebGL context to use for texture operations.
     *
     * Can be either a WebGL 2.0 or WebGL 1.0 rendering context.
     * When provided, the factory reuses this context instead of creating
     * a new one.
     *
     * When omitted or `null`, the factory may initialize its own
     * WebGL context, depending on the implementation.
     */
    preinitializedWebGLContext?: WebGL2RenderingContext | WebGLRenderingContext | null;

    /**
     * WebGPU device used by {@link Ktx2Texture.gpuUpload}.
     *
     * Enable the compression features your formats need when you request
     * the device, for example `texture-compression-bc`,
     * `texture-compression-etc2`, or `texture-compression-astc`.
     */
    preinitializedGPUDevice?: GPUDevice | null;

    /**
     * URL of `ris_ktx2.wasm`, the WebAssembly binary of `ris_ktx2`.
     *
     * Defaults to the `ris_ktx2.wasm` file next to this package's module, which a
     * bundler such as Vite emits as an asset. Set it when your bundler does not
     * handle `new URL("...", import.meta.url)` (for example esbuild with an IIFE
     * output), or to serve the file from a CDN or a webview resource URI.
     * A relative URL resolves against the page, like `fetch`. The package also
     * exports the file as `ris-ktx2/ris_ktx2.wasm`.
     *
     * Only used by the call that loads the module: the module is loaded once
     * per JavaScript realm, so later calls ignore it. Ignored when
     * {@link Ktx2FactoryInitializeParams.wasmBinary} is set.
     */
    wasmUrl?: string | URL;

    /**
     * The bytes of `ris_ktx2.wasm`, when you have already read them, for example
     * in a worker or a host that cannot serve the file. Skips the fetch.
     *
     * Only used by the call that loads the module, like
     * {@link Ktx2FactoryInitializeParams.wasmUrl}.
     */
    wasmBinary?: ArrayBuffer | Uint8Array;

    /**
     * Load the multi-threaded (`-pthread`) WebAssembly build (`ris_ktx2_mt.wasm`)
     * for multi-threaded Basis and ASTC encoding.
     *
     * Requires `SharedArrayBuffer`, so the host page must send
     * `Cross-Origin-Opener-Policy: same-origin` and
     * `Cross-Origin-Embedder-Policy: require-corp` headers in browsers.
     * The package also exports the binary as `ris-ktx2/ris_ktx2_mt.wasm`.
     *
     * Only used by the call that loads the module, like
     * {@link Ktx2FactoryInitializeParams.wasmUrl}. Defaults to `false`
     * (single-threaded `ris_ktx2.wasm`).
     */
    threaded?: boolean;
}

/**
 * Loads and creates KTX2 textures. This is the main entry point of the package.
 *
 * Call {@link Ktx2Factory.initializeAsync} and wait for it before any other
 * method. The `ris_ktx2` WebAssembly module is loaded once per JavaScript realm
 * and shared by every `Ktx2Factory` in that realm. The main thread and each
 * worker initialize their own factory.
 *
 * Textures are returned as {@link Ktx2Texture}. Call
 * {@link Ktx2Texture.delete} on each one when you are done with it.
 *
 * @example
 * ```ts
 * import { Ktx2Factory, KtxTranscodeFlags, KtxTranscodeFormat } from "ris-ktx2";
 *
 * const factory = new Ktx2Factory();
 * await factory.initializeAsync();
 *
 * const texture = await factory.loadAsync("/textures/example.ktx2");
 * if (texture.needsTranscoding) {
 *     texture.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.None);
 * }
 * const pixels = texture.getImage(0).slice();
 * texture.delete();
 * ```
 * @public
 */
export class Ktx2Factory {

    private static ktxLib?: RisKtx2Module;

    /** In-flight load, shared by concurrent `initializeAsync` calls. */
    private static ktxLibPromise?: Promise<void>;

    /** @inheritDoc */
    public async initializeAsync(params?: Ktx2FactoryInitializeParams): Promise<void> {
        if (!Ktx2Factory.ktxLib && !Ktx2Factory.ktxLibPromise) {
            Ktx2Factory.ktxLibPromise = createKtxModuleAsync({
                wasmUrl: params?.wasmUrl,
                wasmBinary: params?.wasmBinary,
                threaded: params?.threaded,
                preinitializedWebGLContext: params?.preinitializedWebGLContext,
                preinitializedWebGPUDevice: params?.preinitializedGPUDevice,
            }).then(
                (ktxLib) => {
                    Ktx2Factory.ktxLib = ktxLib;
                },
                (error: unknown) => {
                    // Allow a later call to retry.
                    Ktx2Factory.ktxLibPromise = undefined;
                    throw error;
                },
            );
        }
        await Ktx2Factory.ktxLibPromise;

        const gl = params?.preinitializedWebGLContext;
        if (gl) {
            // ris_ktx2 registers Module.preinitializedWebGLContext in its GL layer on the
            // first glUpload. Setting it here also switches the context for later calls.
            const ktxLib = Ktx2Factory.requireKtxLib();
            ktxLib.preinitializedWebGLContext = gl;
            // Make it current now, reusing its handle when it was registered before.
            const GL = ktxLib.GL;
            // The single-threaded build keeps GL.contexts as an array, the multi-threaded
            // build as an object keyed by handle. In both, the key is the context handle.
            let handle = -1;
            for (const [key, context] of Object.entries(GL.contexts)) {
                if (context?.GLctx === gl) {
                    handle = Number(key);
                    break;
                }
            }
            if (handle < 0) {
                handle = GL.registerContext(gl, {
                    majorVersion: typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext ? 2 : 1,
                });
            }
            GL.makeContextCurrent(handle);
            Ktx2TextureImpl.glContext = gl;
        }

        const gpuDevice = params?.preinitializedGPUDevice;
        if (gpuDevice) {
            // Used by wgpuUpload when no device is passed, also switches the device for later calls.
            Ktx2Factory.requireKtxLib().preinitializedWebGPUDevice = gpuDevice;
            Ktx2TextureImpl.gpuDevice = gpuDevice;
        }
    }

    /** @inheritDoc */
    public async loadAsync(blob: string|File): Promise<Ktx2Texture> {
        Ktx2Factory.requireKtxLib();

        let buffer: ArrayBuffer;
        let filePath: string;

        if(typeof blob !== "string"){
            filePath = blob.name;
            buffer = await blob.arrayBuffer();
        }
        else {
            filePath = blob;
            buffer = await readSourceBytes(blob);
        }

        return Ktx2Factory.createFromBytes(new Uint8Array(buffer), filePath);
    }

    /** @inheritDoc */
    public create(createInfo: KtxTextureCreateInfo, storage?: KtxCreateStorage): Ktx2Texture {
        const ktxLib = Ktx2Factory.requireKtxLib();
        const ktxCreateInfo = new ktxLib.TextureCreateInfo();

        try {
            const baseDepth = createInfo.baseDepth ?? 1;
            const numDimensions = createInfo.numDimensions ?? (baseDepth > 1 ? 3 : 2);
            const generateMipmaps = createInfo.generateMipmaps ?? false;

            ktxCreateInfo.baseWidth = createInfo.baseWidth;
            ktxCreateInfo.baseHeight = createInfo.baseHeight;
            ktxCreateInfo.vkFormat = Mapper.mapVkFormat(createInfo.vkFormat ?? VkFormat.R8G8B8A8_SRGB);
            ktxCreateInfo.baseDepth = baseDepth;
            ktxCreateInfo.numDimensions = numDimensions;
            ktxCreateInfo.numLevels = createInfo.numLevels ?? 1;
            ktxCreateInfo.numLayers = createInfo.numLayers ?? 1;
            ktxCreateInfo.numFaces = createInfo.numFaces ?? 1;
            ktxCreateInfo.isArray = createInfo.isArray ?? false;
            if (createInfo.isCubemap) {
                ktxCreateInfo.isCubemap = true;
            }
            ktxCreateInfo.generateMipmaps = generateMipmaps;

            const ktxStorage = Mapper.mapStorage(ktxLib, storage ?? KtxCreateStorage.AllocStorage);

            const ktxTexture = ktxLib.Ktx2Texture.create(ktxCreateInfo, ktxStorage);
            if (!ktxTexture.isValid()) {
                const error = Mapper.mapErrorCodeFromKtxLib(ktxTexture.getLastError());
                ktxTexture.delete?.();
                throw new Error(`ris_ktx2 could not create texture: ${KtxErrorCode[error] ?? error}.`);
            }
            return new Ktx2TextureImpl(ktxLib, ktxTexture, {
                baseWidth: ktxCreateInfo.baseWidth,
                baseHeight: ktxCreateInfo.baseHeight,
                baseDepth,
                numDimensions,
                vkFormat: ktxCreateInfo.vkFormat,
                numLevels: ktxCreateInfo.numLevels,
                numLayers: ktxCreateInfo.numLayers,
                numFaces: ktxCreateInfo.numFaces,
                isArray: ktxCreateInfo.isArray,
                isCubemap: ktxCreateInfo.isCubemap,
                generateMipmaps,
            });
        } finally {
            // TextureCreateInfo is an Embind object and must be freed explicitly.
            ktxCreateInfo.delete?.();
        }
    }

    /** @inheritDoc */
    public createFromBuffer(buffer: ArrayBufferView<ArrayBufferLike>): Ktx2Texture {
        Ktx2Factory.requireKtxLib();
        return Ktx2Factory.createFromBytes(new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength));
    }

    /** Returns the loaded `ris_ktx2` module, or throws when `initializeAsync` has not finished. */
    private static requireKtxLib(): RisKtx2Module {
        if (!Ktx2Factory.ktxLib) {
            throw new Error("Ktx2Factory is not initialized. Call and await initializeAsync() first.");
        }
        return Ktx2Factory.ktxLib;
    }

    /** Loads KTX2 file bytes with `ris_ktx2` and wraps them in a texture. */
    private static createFromBytes(bytes: Uint8Array, filePath?: string): Ktx2Texture {
        const ktxLib = Ktx2Factory.requireKtxLib();

        const ktxTexture = ktxLib.Ktx2Texture.createFromMemory(bytes);

        if (!ktxTexture.isValid()) {
            ktxTexture.delete?.();
            throw new Error(`libktx could not read ${filePath ? `"${filePath}"` : "the buffer"}. It may not be a valid KTX2 file.`);
        }

        return new Ktx2TextureImpl(ktxLib, ktxTexture, bytes, filePath);
    }
}

/** Fetches `source` and returns the response body. Throws for a non-2xx status. */
async function readSourceBytes(source: string): Promise<ArrayBuffer> {
    const response = await fetch(source);
    if (!response.ok) {
        const status = `${response.status} ${response.statusText}`.trim();
        throw new Error(`Failed to fetch "${source}": HTTP ${status}`);
    }
    return await response.arrayBuffer();
}
