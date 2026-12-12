import {KtxCreateStorage} from "./KtxCreateStorage";
import type {IKtx2Texture} from "./IKtx2Texture";
import type {IKtxTextureCreateInfo} from "./IKtxTextureCreateInfo";
import type {IKtx2FactoryInitializeParams} from "./Ktx2Factory";

/**
 * Loads and creates KTX2 textures.
 *
 * {@link Ktx2Factory} is the implementation in this package. Call
 * {@link IKtx2Factory.initializeAsync} and wait for it before you call
 * {@link IKtx2Factory.loadAsync}, {@link IKtx2Factory.create}, or
 * {@link IKtx2Factory.createFromBuffer}. Those methods throw an `Error`
 * if the factory is not initialized.
 * @public
 */
export interface IKtx2Factory {

    /**
     * Loads the libktx WebAssembly module.
     *
     * The module is loaded once per JavaScript realm and shared by every
     * factory in that realm. Calls made while the load is running wait for
     * the same load, and later calls resolve without loading it again. If the
     * load fails, the promise rejects and the next call tries again. The main
     * thread and each worker load their own copy.
     *
     * The WebAssembly binary is fetched from the `libktx.wasm` file shipped next
     * to this package's module. Pass {@link IKtx2FactoryInitializeParams.wasmUrl}
     * or {@link IKtx2FactoryInitializeParams.wasmBinary} to load it from
     * somewhere else.
     *
     * @param params - Optional settings. Pass
     * {@link IKtx2FactoryInitializeParams.preinitializedWebGLContext} to make
     * that context current for {@link IKtx2Texture.glUpload}. It is applied
     * on every call, so a later call can switch contexts.
     * @returns A promise that resolves when the module is ready.
      *
      * @example
      * ```ts
      * const factory = new Ktx2Factory();
      * await factory.initializeAsync();
      *
      * // Serve libktx.wasm yourself, or pass its bytes.
      * // await factory.initializeAsync({ wasmUrl: "/libktx.wasm" });
      * // await factory.initializeAsync({ wasmBinary: bytes });
      * ```
     */
    initializeAsync(params?: IKtx2FactoryInitializeParams): Promise<void>;

    /**
     * Loads a KTX2 file from a URL or a `File`.
     *
     * A string is fetched with `fetch`. A `File` is read with
     * `File.arrayBuffer()`.
     *
     * @param blob - URL to fetch, or a `File`, for example from an
     * `<input type="file">` element.
     * @returns The loaded texture. Its {@link IKtx2Texture.filePath} is the
     * URL or the file name.
     * @throws {Error} When the factory is not initialized, the HTTP response
     * is not successful, or libktx cannot read the data as KTX2.
     *
     * @example
     * ```ts
     * const texture = await factory.loadAsync("/textures/example.ktx2");
     * console.log(texture.baseWidth, texture.baseHeight, texture.numLevels);
     * texture.delete();
     * ```
     */
    loadAsync(blob: string | File): Promise<IKtx2Texture>;

    /**
     * Creates an empty 2D texture, 2D texture array, or cubemap.
     *
     * The texture has {@link IKtxTextureCreateInfo.numLayers} array layers,
     * {@link IKtxTextureCreateInfo.numFaces} faces, and
     * {@link IKtxTextureCreateInfo.numLevels} mip levels. Mipmaps are not
     * generated, so fill each image with {@link IKtx2Texture.setImageFromMemory}.
     *
     * @param createInfo - Width, height, format, and optional layer, face, and mip counts.
     * Only {@link VkFormat.R8G8B8A8_UNORM} and {@link VkFormat.R8G8B8A8_SRGB}
     * are supported.
     * @param storage - Whether to allocate image storage. Defaults to
     * {@link KtxCreateStorage.ALLOC_STORAGE}.
     * @returns The new texture.
     * @throws {Error} When `createInfo.vkFormat` is not a supported format.
     *
     * @example
     * ```ts
     * const texture = factory.create({ baseWidth: 256, baseHeight: 256 });
     * texture.setImageFromMemory(0, 0, 0, new Uint8Array(256 * 256 * 4));
     * ```
     */
    create(createInfo: IKtxTextureCreateInfo, storage?: KtxCreateStorage): IKtx2Texture;

    /**
     * Creates a texture from the bytes of a KTX2 file that is already in memory.
     *
     * Any `ArrayBufferView` works, including `DataView` and views with a
     * byte offset. The bytes are read in place, not copied first.
     *
     * @param buffer - KTX2 file bytes.
     * @returns The loaded texture.
     * @throws {Error} When the factory is not initialized or libktx cannot
     * read the data as KTX2.
     *
     * @example
     * ```ts
     * const response = await fetch("/textures/example.ktx2");
     * const texture = factory.createFromBuffer(new Uint8Array(await response.arrayBuffer()));
     * ```
     */
    createFromBuffer(buffer: ArrayBufferView<ArrayBufferLike>): IKtx2Texture;
}
