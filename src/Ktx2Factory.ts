import {createKtxModuleAsync} from "./createKtxModuleAsync";
import type {IKtx2Texture} from "./IKtx2Texture";
import type {IKtxTextureCreateInfo} from "./IKtxTextureCreateInfo";
import {KtxCreateStorage} from "./KtxCreateStorage";
import {VkFormat} from "./VkFormat";
import {Mapper} from "./Mapper";
import type {IKtx2Factory} from "./IKtx2Factory";
import {Ktx2Texture} from "./Ktx2Texture";

/**
 * Parameters used to initialize the KTX2 factory.
 */
export interface IKtx2FactoryInitializeParams {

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
     * WebGPU device used by {@link IKtx2Texture.gpuUpload}.
     *
     * Enable the compression features your formats need when you request
     * the device, for example `texture-compression-bc`,
     * `texture-compression-etc2`, or `texture-compression-astc`.
     */
    preinitializedGPUDevice?: GPUDevice | null;

    /**
     * URL of `libktx.wasm`, the WebAssembly binary of libktx.
     *
     * Defaults to the `libktx.wasm` file next to this package's module, which a
     * bundler such as Vite emits as an asset. Set it when your bundler does not
     * handle `new URL("...", import.meta.url)` (for example esbuild with an IIFE
     * output), or to serve the file from a CDN or a webview resource URI.
     * A relative URL resolves against the page, like `fetch`. The package also
     * exports the file as `ris-ktx2/libktx.wasm`.
     *
     * Only used by the call that loads the module: the module is loaded once
     * per JavaScript realm, so later calls ignore it. Ignored when
     * {@link IKtx2FactoryInitializeParams.wasmBinary} is set.
     */
    wasmUrl?: string | URL;

    /**
     * The bytes of `libktx.wasm`, when you have already read them, for example
     * in a worker or a host that cannot serve the file. Skips the fetch.
     *
     * Only used by the call that loads the module, like
     * {@link IKtx2FactoryInitializeParams.wasmUrl}.
     */
    wasmBinary?: ArrayBuffer | Uint8Array;
}

/**
 * Loads and creates KTX2 textures. This is the main entry point of the package.
 *
 * Call {@link Ktx2Factory.initializeAsync} and wait for it before any other
 * method. The libktx module is loaded once per JavaScript realm and shared by
 * every `Ktx2Factory` in that realm. The main thread and each worker
 * initialize their own factory.
 *
 * Textures are returned as {@link IKtx2Texture}. Call
 * {@link IKtx2Texture.delete} on each one when you are done with it.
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
 *     texture.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.NONE);
 * }
 * const pixels = texture.getImage(0).slice();
 * texture.delete();
 * ```
 * @public
 */
export class Ktx2Factory implements IKtx2Factory {

    private static _ktxLib?: any;

    /** In-flight load, shared by concurrent `initializeAsync` calls. */
    private static _ktxLibPromise?: Promise<void>;

    /** @inheritDoc */
    public async initializeAsync(params?: IKtx2FactoryInitializeParams): Promise<void> {
        if (!Ktx2Factory._ktxLib && !Ktx2Factory._ktxLibPromise) {
            Ktx2Factory._ktxLibPromise = createKtxModuleAsync({wasmUrl: params?.wasmUrl, wasmBinary: params?.wasmBinary}).then(
                (ktxLib) => {
                    Ktx2Factory._ktxLib = ktxLib;
                },
                (error: unknown) => {
                    // Allow a later call to retry.
                    Ktx2Factory._ktxLibPromise = undefined;
                    throw error;
                },
            );
        }
        await Ktx2Factory._ktxLibPromise;

        const gl = params?.preinitializedWebGLContext;
        if (gl) {
            // Emscripten's GL.makeContextCurrent takes a context handle, not
            // the WebGL context, so register the context first.
            const GL = Ktx2Factory._ktxLib.GL;
            const handle = GL.registerContext(gl, {
                majorVersion: typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext ? 2 : 1,
            });
            GL.makeContextCurrent(handle);
        }

        const gpuDevice = params?.preinitializedGPUDevice;
        if (gpuDevice) {
            Ktx2Texture.gpuDevice = gpuDevice;
        }
    }

    /** @inheritDoc */
    public async loadAsync(blob: string|File): Promise<IKtx2Texture> {
        Ktx2Factory._requireKtxLib();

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

        return Ktx2Factory._createFromBytes(new Uint8Array(buffer), filePath);
    }

    /** @inheritDoc */
    public create(createInfo: IKtxTextureCreateInfo, storage?: KtxCreateStorage): IKtx2Texture {
        const ktxLib = Ktx2Factory._requireKtxLib();
        const ktxCreateInfo = new ktxLib.textureCreateInfo();

        try {
            // Copy to ktx create info.
            ktxCreateInfo.baseWidth = createInfo.baseWidth;
            ktxCreateInfo.baseHeight = createInfo.baseHeight;
            ktxCreateInfo.vkFormat = Mapper.mapVkFormat(ktxLib, createInfo.vkFormat ?? VkFormat.R8G8B8A8_SRGB);
            ktxCreateInfo.baseDepth = 1;
            ktxCreateInfo.numDimensions = 2;
            ktxCreateInfo.numLevels = createInfo.numLevels ?? 1;
            ktxCreateInfo.numLayers = createInfo.numLayers ?? 1;
            ktxCreateInfo.numFaces = createInfo.numFaces ?? 1;
            ktxCreateInfo.isArray = createInfo.isArray ?? false;
            ktxCreateInfo.isCubemap = createInfo.isCubemap ?? false;
            ktxCreateInfo.generateMipmaps = false;

            const ktxStorage = Mapper.mapStorage(ktxLib, storage ?? KtxCreateStorage.ALLOC_STORAGE);

            const ktxTexture = new ktxLib.texture(ktxCreateInfo, ktxStorage);
            return new Ktx2Texture(ktxLib, ktxTexture, ktxCreateInfo);
        } finally {
            // textureCreateInfo is an Embind object and must be freed explicitly.
            ktxCreateInfo.delete?.();
        }
    }

    /** @inheritDoc */
    public createFromBuffer(buffer: ArrayBufferView<ArrayBufferLike>): IKtx2Texture {
        Ktx2Factory._requireKtxLib();
        return Ktx2Factory._createFromBytes(new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength));
    }

    /** Returns the loaded libktx module, or throws when `initializeAsync` has not finished. */
    private static _requireKtxLib(): any {
        if (!Ktx2Factory._ktxLib) {
            throw new Error("Ktx2Factory is not initialized. Call and await initializeAsync() first.");
        }
        return Ktx2Factory._ktxLib;
    }

    /** Loads KTX2 file bytes with libktx and wraps them in a texture. */
    private static _createFromBytes(bytes: Uint8Array, filePath?: string): IKtx2Texture {
        const ktxLib = Ktx2Factory._requireKtxLib();

        const ktxTexture = new ktxLib.texture(bytes);

        // libktx does not throw on bad data. It logs an error and returns an
        // empty texture.
        if (!ktxTexture.baseWidth) {
            ktxTexture.delete?.();
            throw new Error(`libktx could not read ${filePath ? `"${filePath}"` : "the buffer"}. It may not be a valid KTX2 file.`);
        }

        return new Ktx2Texture(ktxLib, ktxTexture, bytes, filePath);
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
