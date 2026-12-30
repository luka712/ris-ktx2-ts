import { type KtxBasisParams } from "./ktx-basis-params";
import { KtxTranscodeFlags } from "./ktx-transcode-flags";
import { KtxTranscodeFormat } from "./ktx-transcode-format";
import { VkFormat } from "./vk-format";
import type { KtxErrorCode } from "./ktx-error-code";
import type { KtxAstcParams } from "./ktx-astc-params";
import type { KtxAstcBlockDimension } from "./ktx-astc-block-dimension";
import type { KtxAstcQualityLevel } from "./ktx-astc-quality-level";
import type { Ktx2Factory } from "./ktx2-factory";
import type { KtxWebGLUploadResult } from "./ktx-webgl-upload-result";
import type { KtxWebGPUUploadResult } from "./ktx-webgpu-upload-result";
import type { KtxSupercompressionScheme } from "./ktx-supercompression-scheme";
import type { KtxDFTransfer } from "./ktx-df-transfer";
import type { KtxDFModel } from "./ktx-df-model";
import type { KtxDFPrimaries } from "./ktx-df-primaries";
import type { GPUUploadParams } from "./gpu-upload-params";
import type { KtxLevelIndex } from "./ktx-level-index";
import type {ConvertCompactParams} from "./convert-compact-params";

/**
 * A KTX2 texture backed by a native libktx texture.
 *
 * Every {@link Ktx2Factory} method returns this interface. The texture owns
 * native memory inside the WebAssembly module, so call
 * {@link Ktx2Texture.delete} when you no longer need it.
 *
 * Methods that return a {@link KtxErrorCode} return the code libktx reported.
 * They do not throw. Invalid arguments, and a result this package does not know,
 * are logged with `console.error` and returned as a {@link KtxErrorCode}.
 *
 * The properties read the native texture each time, so they reflect
 * compression, transcoding, and deflate.
 *
 * @example
 * ```ts
 * const texture = await factory.loadAsync("/textures/example.ktx2");
 * try {
 *     if (texture.needsTranscoding) {
 *         texture.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.None);
 *     }
 *     const pixels = texture.getImage(0).slice();
 * } finally {
 *     texture.delete();
 * }
 * ```
 */
export interface Ktx2Texture {

    /**
     * Source of the texture.
     *
     * For {@link Ktx2Factory.loadAsync} this is the URL string, or the
     * `name` of the `File`. A copy keeps the value of its source.
     * Textures from {@link Ktx2Factory.create} and
     * {@link Ktx2Factory.createFromBuffer} leave it `undefined`.
     */
    readonly filePath?: string;

    /** Width of the base mip level, in pixels. */
    readonly baseWidth: number;

    /** Height of the base mip level, in pixels. */
    readonly baseHeight: number;

    /**
     * Depth of the base mip level, in pixels.
     *
     * `0` for 1D and 2D textures (including 2D arrays and cubemaps), matching
     * the KTX2 header `pixelDepth`. Greater than `0` for 3D textures.
     */
    readonly baseDepth: number;

    /**
     * Size in bytes of the data type used for endianness conversion
     * (the KTX2 header `typeSize`).
     *
     * `1` for 8-bit formats and for block-compressed formats. For loaded
     * textures this is the raw header value. Textures from
     * {@link Ktx2Factory.create} report `1`, the type size of the supported
     * RGBA8 formats.
     */
    readonly typeSize: number;

    /**
     * Total size of the image data for all levels, layers, and faces, in bytes.
     *
     * Reflects the current data, so it changes after compression,
     * transcoding, and deflate.
     */
    readonly dataSize: number;

    /**
     * Key-value metadata stored in the KTX2 texture.
     *
     * Keys and values are decoded as UTF-8, with any trailing NUL stripped
     * from string values. Updates live after {@link Ktx2Texture.addKVPairString},
     * {@link Ktx2Texture.addKVPairByte}, and {@link Ktx2Texture.deleteKVPair}.
     *
     * @example
     * ```ts
     * const orientation = texture.kvData["KTXorientation"];
     * ```
     */
    readonly kvData: {[id:string]: string};

    /**
     * The raw data format descriptor as 32-bit words, like libktx
     * `ktxTexture2.pDfd`. Word 0 is `dfdTotalSize`, the DFD size in bytes,
     * followed by the descriptor blocks.
     *
     * A copy read from the file at load time, or from the native texture
     * after a successful {@link Ktx2Texture.setOetf} or
     * {@link Ktx2Texture.setPrimaries}. Unlike libktx, it does not
     * change after {@link Ktx2Texture.compressBasis},
     * {@link Ktx2Texture.transcodeBasis}, or the other compress calls.
     * Empty for textures from {@link Ktx2Factory.create} until one of those
     * setters is called.
     */
    readonly dfd: Uint32Array;


    /**
     * The level index from the file header, one entry per mip level with
     * level 0 first (libktx `ktxTexture2._private->_levelIndex`). A file with
     * `levelCount` 0 has one entry.
     *
     * Offsets are from the start of the file, as stored. libktx rebases them
     * to its in-memory image data; {@link Ktx2Texture.getImageOffset} gives
     * offsets on that basis.
     *
     * Read at load time and not updated after transcoding, compression, or
     * deflate. Empty for textures from {@link Ktx2Factory.create}.
     */
    readonly levelIndex: readonly KtxLevelIndex[];

    /**
     * The supercompression global data, such as the BasisLZ codebooks of an
     * ETC1S texture (libktx `ktxTexture2._private->_supercompressionGlobalData`).
     *
     * A copy read from the file at load time; empty when the file has none.
     * It does not change after {@link Ktx2Texture.compressBasis},
     * {@link Ktx2Texture.transcodeBasis}, or deflate. Empty for textures
     * from {@link Ktx2Factory.create}.
     */
    readonly supercompressionGlobalData: Uint8Array;

    /**
     * Whether the image data is Basis Universal (ETC1S or UASTC) and must be
     * transcoded before it can be read or uploaded to a GPU.
     *
     * Becomes `true` after {@link Ktx2Texture.compressBasis} and `false`
     * after a successful {@link Ktx2Texture.transcodeBasis}.
     */
    readonly needsTranscoding: boolean;

    /** Number of mip levels stored in the texture.  */
    readonly numLevels: number;

    /** Number of array layers in the texture. */
    readonly numLayers: number;

    /**
     * Whether the texture is a 2D texture array.
     *
     * For loaded textures this is `true` when the KTX2 header `layerCount` is
     * not `0`. Textures from {@link Ktx2Factory.create} take it from
     * {@link KtxTextureCreateInfo.isArray}.
     */
    readonly isArray: boolean;

    /**
     * Whether the texture is a cubemap.
     *
     * For loaded textures this is `true` when the KTX2 header `faceCount` is
     * `6`. Textures from {@link Ktx2Factory.create} take it from
     * {@link KtxTextureCreateInfo.isCubemap}.
     */
    readonly isCubemap: boolean;

    /** Number of faces in the texture. */
    readonly numFaces: number;

    /**
     * Vulkan format of the current image data.
     *
     * Basis Universal data reports {@link VkFormat.UNDEFINED}. After
     * {@link Ktx2Texture.transcodeBasis} it reports the format of the
     * transcoded data, for example {@link VkFormat.BC7_UNORM_BLOCK}, or the
     * sRGB variant for sRGB textures.
     */
    readonly vkFormat: VkFormat;

    /**
     * Supercompression scheme applied to the texture's image data.
     *
     * Reports the scheme currently stored in the native KTX texture:
     * - {@link KtxSupercompressionScheme.None}: No supercompression.
     * - {@link KtxSupercompressionScheme.BasisLz}: Basis Universal LZ supercompression
     *   used with ETC1S data.
     * - {@link KtxSupercompressionScheme.Zstd}: Zstandard lossless supercompression.
     * - {@link KtxSupercompressionScheme.Zlib}: Zlib lossless supercompression.
     *
     * The value reflects changes made by {@link Ktx2Texture.compressBasis},
     * {@link Ktx2Texture.deflateZstd}, and {@link Ktx2Texture.deflateZlib}.
     *
     * @remarks
     * This property describes the KTX container's supercompression scheme,
     * not the GPU texture format. For example, a BC7 texture can use
     * {@link KtxSupercompressionScheme.Zstd} supercompression.
     */
    readonly supercompressionScheme: KtxSupercompressionScheme;

    /**
     * Transfer function (OETF) from the texture's data format descriptor.
     *
     * {@link KtxDFTransfer.SRGB} means the color data is sRGB-encoded and
     * should be uploaded with an sRGB format, {@link KtxDFTransfer.LINEAR}
     * means it is linear. Textures created with {@link Ktx2Factory.create}
     * take it from their `vkFormat` (for example `R8G8B8A8_SRGB` is sRGB).
     */
    readonly oetf: KtxDFTransfer;

    /**
     * Sets the transfer function (OETF) in the texture's data format
     * descriptor, like libktx `ktxTexture2_SetOETF`
     * (`ktxTexture2_SetTransferFunction`).
     *
     * Updates {@link Ktx2Texture.oetf} and {@link Ktx2Texture.dfd}. Does not
     * change {@link Ktx2Texture.vkFormat} or the image data.
     *
     * @param oetf - The transfer function to set.
     * @returns {@link KtxErrorCode.Success}, or
     * {@link KtxErrorCode.InvalidOperation} when the transfer function is
     * incompatible with {@link Ktx2Texture.vkFormat} (for example
     * {@link KtxDFTransfer.SRGB} on a linear format that has an sRGB
     * variant). Returns {@link KtxErrorCode.InvalidValue} for an unknown
     * transfer function.
     */
    setOetf(oetf: KtxDFTransfer): KtxErrorCode;

    /**
     * Sets the color primaries in the texture's data format descriptor, like
     * libktx `ktxTexture2_SetPrimaries`.
     *
     * Updates {@link Ktx2Texture.primaries} and {@link Ktx2Texture.dfd}.
     *
     * @param primaries - The color primaries to set.
     * @returns {@link KtxErrorCode.Success}, or
     * {@link KtxErrorCode.InvalidValue} for unknown primaries.
     */
    setPrimaries(primaries: KtxDFPrimaries): KtxErrorCode;

    /**
     * Whether the texture uses a block-compressed format, as reported by
     * `ktxTexture.isCompressed`.
     */
    readonly isCompressed: boolean;

    /**
     * Number of texture dimensions (`1`, `2`, or `3`), as reported by
     * `ktxTexture.numDimensions`.
     */
    readonly numDimensions: number;

    /**
     * Data Format Descriptor color model of the texture, matching
     * `khr_df_model_e`.
     */
    readonly colorModel: KtxDFModel;

    /**
     * Data Format Descriptor color primaries of the texture, matching
     * `khr_df_primaries_e`.
     */
    readonly primaries: KtxDFPrimaries;

    /**
     * Whether color values are premultiplied by alpha in the Data Format
     * Descriptor.
     */
    readonly premultipliedAlpha: boolean;

    /**
     * Number of color components in the texture format (for example `4` for
     * `RGBA8`).
     */
    readonly numComponents: number;

    /**
     * Whether mipmaps should be generated for the texture when it is loaded
     * into a 3D API, as reported by `ktxTexture.generateMipmaps`.
     *
     * For loaded textures this is `true` when the KTX2 header `levelCount`
     * is `0`.
     */
    readonly generateMipmaps: boolean;

    /**
     * Orientation of the logical texture axes, like libktx
     * `ktxTexture.orientation`. One character per dimension, for example
     * `rd` (right, down).
     *
     * Read from the current `KTXorientation` key/value pair, so it reflects
     * edits made with {@link Ktx2Texture.addKVPairString},
     * {@link Ktx2Texture.addKVPairByte}, and {@link Ktx2Texture.deleteKVPair}.
     * Without that key, the default is `r`, `rd`, or `rdo` for 1D, 2D, or 3D
     * textures.
     */
    readonly orientation: string;

    /**
     * Whether the texture is a video texture, like libktx
     * `ktxTexture2.isVideo`.
     *
     * `true` for an array texture with a `KTXanimData` key/value pair.
     * Reflects edits to that pair.
     */
    readonly isVideo: boolean;

    /**
     * Duration between frames of the video texture, in
     * {@link Ktx2Texture.timescale} units, like libktx
     * `ktxTexture2.duration`.
     *
     * Read from the current `KTXanimData` key/value pair (12 bytes: three
     * little-endian `Uint32` fields). `0` when the texture is not a video
     * texture.
     */
    readonly duration: number;

    /**
     * Timescale of the video texture (units per second), like libktx
     * `ktxTexture2.timescale`.
     *
     * Read from the current `KTXanimData` key/value pair. `0` when the
     * texture is not a video texture.
     */
    readonly timescale: number;

    /**
     * Number of times the video texture loops, like libktx
     * `ktxTexture2.loopcount`. `0` means it loops forever.
     *
     * Read from the current `KTXanimData` key/value pair. Also `0` when the
     * texture is not a video texture.
     */
    readonly loopcount: number;

    /**
     * Size in bytes of the image data without Zstandard or ZLIB
     * supercompression, like libktx `ktxTexture_GetDataSizeUncompressed`.
     *
     * For Basis Universal data this is the same as
     * {@link Ktx2Texture.dataSize}.
     */
    readonly dataSizeUncompressed: number;

    /**
     * Size in bytes of one element of the texture's images, like libktx
     * `ktxTexture_GetElementSize`.
     *
     * An element is one texel for uncompressed formats (`4` for `RGBA8`) and
     * one block for block-compressed formats (`16` for `BC7`).
     */
    readonly elementSize: number;

    /**
     * Size in bytes of one component of the texture format, as reported by
     * libktx `ktxTexture2_GetComponentInfo`.
     *
     * `1` for `RGBA8`. For block-compressed formats this is the size
     * reported for a DFD sample. `0` for packed formats such as
     * `A2B10G10R10`, or when libktx reports no component information.
     *
     * @see {@link Ktx2Texture.numComponents}
     */
    readonly componentSize: number;

    /**
     * Returns a copy of the whole image data buffer, like libktx
     * `ktxTexture_GetData`.
     *
     * Contains every level, layer, and face as currently stored, including
     * compressed or supercompressed data. Use
     * {@link Ktx2Texture.getImageOffset} to find one image in it.
     *
     * @returns A copy of the bytes. Empty when the texture has no storage.
     */
    getData(): Uint8Array;

    /**
     * Transcodes Basis Universal data to a GPU block format or to RGBA32.
     *
     * Supported targets: {@link KtxTranscodeFormat.ETC1_RGB},
     * {@link KtxTranscodeFormat.ETC2_RGBA}, {@link KtxTranscodeFormat.ETC},
     * {@link KtxTranscodeFormat.BC1_RGB}, {@link KtxTranscodeFormat.BC3_RGBA},
     * {@link KtxTranscodeFormat.BC1_OR_3}, {@link KtxTranscodeFormat.BC4_R},
     * {@link KtxTranscodeFormat.BC5_RG}, {@link KtxTranscodeFormat.BC7_RGBA},
     * {@link KtxTranscodeFormat.ETC2_EAC_R11}, {@link KtxTranscodeFormat.ETC2_EAC_RG11},
     * {@link KtxTranscodeFormat.ASTC_4x4_RGBA}, {@link KtxTranscodeFormat.RGBA32},
     * {@link KtxTranscodeFormat.RGB565}, {@link KtxTranscodeFormat.BGR565}, and
     * {@link KtxTranscodeFormat.RGBA4444}. Any other target returns
     * {@link KtxErrorCode.UnsupportedFeature}.
     *
     * `transcodeFlags` is passed to libktx as is. Combine
     * {@link KtxTranscodeFlags} values with bitwise OR.
     *
     * After success, the image data is in the target format,
     * {@link Ktx2Texture.vkFormat} reports it, and
     * {@link Ktx2Texture.needsTranscoding} is `false`.
     *
     * @param transcodeFormat - Target format.
     * @param transcodeFlags - Transcode options. Pass {@link KtxTranscodeFlags.None} for none.
     * @returns {@link KtxErrorCode.Success}, or the libktx error. libktx
     * returns {@link KtxErrorCode.InvalidOperation} when the texture is not
     * Basis Universal data, for example because it was already transcoded.
     * Returns {@link KtxErrorCode.UnsupportedFeature} when `transcodeFormat`
     * is not one of the supported targets, and {@link KtxErrorCode.InvalidValue}
     * when `transcodeFlags` has bits libktx does not define.
     *
     * @example
     * ```ts
     * if (texture.needsTranscoding) {
     *     const result = texture.transcodeBasis(KtxTranscodeFormat.BC7_RGBA, KtxTranscodeFlags.None);
     *     if (result !== KtxErrorCode.Success) {
     *         throw new Error(`Transcode failed: ${KtxErrorCode[result]}`);
     *     }
     * }
     * ```
     */
    transcodeBasis(transcodeFormat: KtxTranscodeFormat, transcodeFlags: KtxTranscodeFlags): KtxErrorCode;

    /**
     * Encodes the image data as Basis Universal (ETC1S or UASTC).
     *
     * The original image data is replaced. Afterward
     * {@link Ktx2Texture.needsTranscoding} is `true`, and the texture must be
     * transcoded before {@link Ktx2Texture.getImage} or a GPU upload.
     *
     * See {@link KtxBasisParams} for the settings and the defaults this
     * package applies.
     *
     * @param basisParams - ETC1S or UASTC encoder settings.
     * @returns {@link KtxErrorCode.Success}, or the libktx error. libktx
     * returns {@link KtxErrorCode.InvalidOperation} when the texture cannot
     * be encoded, for example because it is already supercompressed or
     * block-compressed. Returns {@link KtxErrorCode.InvalidValue} when
     * {@link KtxBasisParams.inputSwizzle} or {@link KtxBasisParams.uastcFlags}
     * is not valid.
     *
     * @example
     * ```ts
     * // ETC1S: small files, lower quality.
     * texture.compressBasis({ qualityLevel: 128, compressionLevel: 2 });
     *
     * // UASTC: larger files, higher quality.
     * texture.compressBasis({ uastc: true, uastcFlags: KtxUastcFlags.LevelSlower, uastcRDO: true });
     * ```
     */
    compressBasis(basisParams: KtxBasisParams): KtxErrorCode;

    /**
     * Encodes the image data as ASTC.
     *
     * The texture must hold uncompressed data, such as a texture from
     * {@link Ktx2Factory.create} with its images set. The data is replaced
     * in place: afterward {@link Ktx2Texture.vkFormat} is the matching ASTC
     * format (for example `ASTC_6X6_SRGB_BLOCK` for an sRGB texture and
     * {@link KtxAstcBlockDimension.D6x6}), {@link Ktx2Texture.dataSize} is the
     * compressed size, and {@link Ktx2Texture.needsTranscoding} is `false`.
     *
     * See {@link KtxAstcParams} for the settings and defaults.
     *
     * @param astcParams - ASTC encoder settings. Omit for 4×4 blocks at
     * {@link KtxAstcQualityLevel.Medium}.
     * @returns {@link KtxErrorCode.Success}, or the libktx error. libktx
     * returns {@link KtxErrorCode.InvalidOperation} when the texture cannot
     * be encoded, for example because it is already block-compressed or
     * supercompressed. Returns {@link KtxErrorCode.InvalidValue} when
     * {@link KtxAstcParams.inputSwizzle}, {@link KtxAstcParams.blockDimension},
     * {@link KtxAstcParams.mode}, or {@link KtxAstcParams.qualityLevel} is
     * not valid.
     *
     * @example
     * ```ts
     * texture.compressAstc({ blockDimension: KtxAstcBlockDimension.D6x6, qualityLevel: KtxAstcQualityLevel.Thorough });
     * ```
     */
    compressAstc(astcParams?: KtxAstcParams): KtxErrorCode;

    /**
     * Converts uncompressed RGBA8 image data to a compact packed format.
     *
     * The texture must hold {@link VkFormat.R8G8B8A8_UNORM} or
     * {@link VkFormat.R8G8B8A8_SRGB} data. Every mip level, layer, and face
     * is converted. After success, {@link Ktx2Texture.vkFormat} is
     * {@link ConvertCompactParams.vkFormat}, each pixel is 2 bytes, and
     * {@link Ktx2Texture.typeSize} is `2`.
     *
     * Supported targets, matching the packed WebGL2 formats:
     * - {@link VkFormat.R4G4B4A4_UNORM_PACK16}: high 4 bits of each channel
     * - {@link VkFormat.R5G6B5_UNORM_PACK16}: 5-bit red and blue, 6-bit green, alpha dropped
     * - {@link VkFormat.R5G5B5A1_UNORM_PACK16}: 5-bit RGB, 1-bit alpha
     *
     * Vulkan has no sRGB variants of these packed formats, so an sRGB source
     * becomes the matching linear format.
     *
     * @param compactParams - Target compact format.
     * @returns {@link KtxErrorCode.Success}, or an error. Returns
     * {@link KtxErrorCode.InvalidValue} when `vkFormat` is not a supported
     * compact format, and {@link KtxErrorCode.InvalidOperation} when the
     * texture still needs transcoding or is not RGBA8.
     *
     * @example
     * ```ts
     * const result = texture.convertCompact({ vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16 });
     * if (result !== KtxErrorCode.Success) {
     *     throw new Error(`convertCompact failed: ${KtxErrorCode[result]}`);
     * }
     * ```
     */
    convertCompact(compactParams: ConvertCompactParams): KtxErrorCode;

    /**
     * Decodes ASTC image data back to uncompressed RGBA8.
     *
     * Afterward {@link Ktx2Texture.vkFormat} is an `R8G8B8A8` format.
     *
     * @returns {@link KtxErrorCode.Success}, or the libktx error, for example
     * {@link KtxErrorCode.InvalidOperation} when the texture is not ASTC.
     */
    decodeAstc(): KtxErrorCode;

    /**
     * Returns the bytes of one image.
     *
     * The result is a view into WebAssembly memory, not a copy. It becomes
     * invalid when the texture is deleted, and can become invalid when the
     * module allocates more memory. Call `slice()` on it to keep the data or to
     * transfer it to another thread.
     *
     * @param level - Mip level. Defaults to `0`.
     * @param layer - Array layer. Defaults to `0`.
     * @param faceSlice - Cube face, or depth slice for 3D textures. Defaults to `0`.
     * @returns A view of the image bytes.
     * @throws {Error} When {@link Ktx2Texture.needsTranscoding} is `true`
     * (call {@link Ktx2Texture.transcodeBasis} first), or when libktx returns
     * no image, for example for a level that does not exist.
     *
     * @example
     * ```ts
     * const baseLevel = texture.getImage(0, 0, 0).slice();
     * ```
     */
    getImage(level?: number, layer?: number, faceSlice?: number): Uint8Array;

    /**
     * Calculate & return the size in bytes of all the images in the specified mip level.
     *
     * For arrays, this is the size of all layers in the level, for cubemaps, the size of all faces in the level and for 3D textures, the size of all depth slices in the level.
     * @param level - Level of interest.
     * @returns The size of every image in the level, in bytes.
     */
    getLevelSize(level: number): number;

    /**
     * Offset of one image within the texture's image data, in bytes, as
     * `ktxTexture2_GetImageOffset` computes it.
     *
     * Image data starts with the smallest mip level, so the offset is
     * relative to {@link Ktx2Texture.levelIndex} entry `numLevels - 1`, not
     * to the start of the file. Within a level, images are ordered by layer,
     * then face or depth slice.
     *
     * Computed from the load-time level index, so it describes the file's
     * layout and is not updated after transcoding or compression. There is no
     * range check.
     *
     * @param level - Mip level, `0` for the base level.
     * @param layer - Array layer.
     * @param faceSlice - Cubemap face, or depth slice of a 3D texture.
     * @returns The offset in bytes.
     * @throws {Error} When the file is supercompressed (BasisLZ, zstd, or
     * zlib), where libktx returns `KTX_INVALID_OPERATION`.
     * @throws {TypeError} For textures from {@link Ktx2Factory.create},
     * which have no level index.
     *
     * @example
     * ```ts
     * const offset = texture.getImageOffset(0, 0, 2);
     * ```
     */
    getImageOffset(level: number, layer: number, faceSlice: number): number;

    /**
     * Returns the row pitch in bytes for a single row of pixels or blocks at
     * the specified mip level, matching `ktxTexture_GetRowPitch`.
     *
     * @param level - Mip level (`0` is the base level).
     */
    getRowPitch(level: number): number;

    /**
     * Returns the size in bytes of a single image (one face or depth slice of
     * one layer) at the specified mip level, matching `ktxTexture_GetImageSize`.
     *
     * @param level - Mip level (`0` is the base level).
     */
    getImageSize(level: number): number;

    /**
     * Creates an independent copy of the native texture.
     *
     * The copy keeps {@link Ktx2Texture.filePath} and
     * {@link Ktx2Texture.numLevels}. Delete the copy separately.
     *
     * @returns The copied texture.
     */
    createCopy(): Ktx2Texture;

    /**
     * Copies image bytes into one image of the texture.
     *
     * `imageData` must be exactly the size of that image, for example
     * `width * height * 4` bytes for the base level of an RGBA8 texture.
     *
     * @param level - Mip level.
     * @param layer - Array layer.
     * @param faceSlice - Cube face, or depth slice for 3D textures.
     * @param imageData - Image bytes.
     * @returns {@link KtxErrorCode.Success}, or the libktx error. libktx
     * returns {@link KtxErrorCode.InvalidOperation} when the size does not
     * match, the image does not exist, the texture was created with
     * {@link KtxCreateStorage.NoStorage}, or the data is supercompressed.
     *
     * @example
     * ```ts
     * const pixels = new Uint8Array(texture.baseWidth * texture.baseHeight * 4);
     * texture.setImageFromMemory(0, 0, 0, pixels);
     * ```
     */
    setImageFromMemory(level: number, layer: number, faceSlice: number, imageData: ArrayBufferView): KtxErrorCode;

    /**
     * Serializes the texture as a KTX2 file.
     *
     * The result is a `Uint8Array` view into WebAssembly memory, not a copy.
     * Copy it, for example with `new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice()`,
     * before you keep it, delete the texture, or transfer it to another thread.
     *
     * @returns The KTX2 file bytes.
     */
    writeToMemory(): ArrayBufferView;

    /**
     * Supercompresses the image data with zlib (deflate).
     *
     * The data stays in its current format and libktx inflates it on load.
     *
     * @param compressionLevel - Compression level from 1 to 9. Higher is
     * smaller and slower.
     * @returns {@link KtxErrorCode.Success}, or the libktx error. libktx
     * returns {@link KtxErrorCode.InvalidOperation} when the data is already
     * supercompressed, for example with Basis Universal ETC1S or a previous deflate.
     */
    deflateZlib(compressionLevel: number): KtxErrorCode;

    /**
     * Supercompresses the image data with Zstandard.
     *
     * The data stays in its current format and libktx inflates it on load.
     * Zstandard is commonly used on UASTC data.
     *
     * @param compressionLevel - Compression level from 1 to 22. Higher is
     * smaller and slower. Levels above 20 use much more memory.
     * @returns {@link KtxErrorCode.Success}, or the libktx error. libktx
     * returns {@link KtxErrorCode.InvalidOperation} when the data is already
     * supercompressed, for example with Basis Universal ETC1S or a previous deflate.
     */
    deflateZstd(compressionLevel: number): KtxErrorCode;

    /**
     * Creates a WebGL texture from this texture's data in the WebGL context
     * passed to {@link Ktx2Factory.initializeAsync} as
     * `preinitializedWebGLContext`.
     *
     * Upload uncompressed or block-compressed data, for example after
     * {@link Ktx2Texture.transcodeBasis} or {@link Ktx2Texture.compressAstc}.
     * The GPU must support the format. Check
     * {@link KtxWebGLUploadResult.error}: `0` (`gl.NO_ERROR`) means success.
     *
     * Enable the WebGL extension for a compressed format with
     * `gl.getExtension` before uploading:
     * - BC1, BC2, BC3: `WEBGL_compressed_texture_s3tc`, plus
     *   `WEBGL_compressed_texture_s3tc_srgb` for sRGB
     * - BC4, BC5: `EXT_texture_compression_rgtc`
     * - BC7: `EXT_texture_compression_bptc`
     * - ETC2 and EAC R11/RG11, including `ETC1_RGB` output (stored as ETC2 RGB):
     *   `WEBGL_compressed_texture_etc`
     * - ASTC: `WEBGL_compressed_texture_astc`
     *
     * The texture is created with libktx's default filters. A texture with
     * one mip level needs `TEXTURE_MIN_FILTER` set to `LINEAR` (or mipmaps)
     * before it can be sampled.
     *
     * @throws {Error} When no WebGL context was passed to
     * {@link Ktx2Factory.initializeAsync}, or while
     * {@link Ktx2Texture.needsTranscoding} is `true`.
     * @returns The upload result containing the error code, created WebGL texture
     * object, and texture target.
      *
      * @example
      * ```ts
      * // The factory was initialized with { preinitializedWebGLContext: gl }.
      * const result = texture.glUpload();
      * if (result.error !== 0) throw new Error(`glUpload failed: ${result.error}`);
      * gl.bindTexture(result.target, result.object!);
      * ```
     */
    glUpload(): KtxWebGLUploadResult;

    /**
     * Creates a 1D, 2D, 2D array, 3D, cubemap, or cubemap array WebGPU texture with every mip level of this texture, on
     * the device passed to {@link Ktx2Factory.initializeAsync} as
     * `preinitializedGPUDevice`.
     *
     * Upload uncompressed or block-compressed data, for example after
     * {@link Ktx2Texture.transcodeBasis} or {@link Ktx2Texture.compressAstc}.
     * The device must have the compression feature for the format enabled,
     * for example `texture-compression-bc` for BC7. WebGPU reports a missing
     * feature as a device validation error, not as a throw. Check
     * {@link KtxWebGPUUploadResult.error}: `0` means success.
     *
     * @param params - Optional settings, such as the texture usage.
     * @returns The upload result. {@link KtxWebGPUUploadResult.error} is `0` on
     * success, {@link KtxWebGPUUploadResult.object} is the created `GPUTexture`,
     * and {@link KtxWebGPUUploadResult.target} is `"1d"`, `"2d"`, `"2d-array"`, `"3d"`, `"cube"`,
     * or `"cube-array"`. When the upload fails, `error` is the `KtxErrorCode` and `object`
     * is `undefined`, for example when the format has no WebGPU equivalent or a
     * block-compressed texture's size is not a multiple of its block size.
     * @throws {Error} When no device was passed to
     * {@link Ktx2Factory.initializeAsync}, or while
     * {@link Ktx2Texture.needsTranscoding} is `true`.
     *
     * @example
     * ```ts
     * await factory.initializeAsync({ preinitializedGPUDevice: device });
     * texture.transcodeBasis(KtxTranscodeFormat.BC7_RGBA, KtxTranscodeFlags.None);
     * const result = texture.gpuUpload();
     * if (result.error !== 0) throw new Error(`gpuUpload failed: ${result.error}`);
     * const gpuTexture = result.object!;
     * ```
     */
    gpuUpload(params?: GPUUploadParams): KtxWebGPUUploadResult;

    /**
     * Adds a string key-value pair to the texture's KTX2 metadata.
     *
     * Metadata is written with {@link Ktx2Texture.writeToMemory}. Keys that
     * begin with `KTX` or `ktx` are reserved by the KTX2 specification; use
     * them only for defined keys such as `KTXorientation` or `KTXwriter`.
     * KTX2 requires unique keys: call {@link Ktx2Texture.deleteKVPair} before
     * adding again if the key may already exist.
     *
     * @param key - UTF-8 metadata key. Must not be empty.
     * @param value - UTF-8 string value stored for `key`.
     * @returns {@link KtxErrorCode.Success}, or the libktx error. libktx
     * returns {@link KtxErrorCode.InvalidValue} when `key` is empty.
     *
     * @example
     * ```ts
     * texture.addKVPairString("KTXwriter", "ris-ktx2-ts");
     * texture.addKVPairString("KTXorientation", "rd");
     * ```
     */
    addKVPairString(key: string, value: string): KtxErrorCode;

    /**
     * Adds a binary key-value pair to the texture's KTX2 metadata.
     *
     * Same rules as {@link Ktx2Texture.addKVPairString}: metadata is written
     * with {@link Ktx2Texture.writeToMemory}, keys must be unique, and keys
     * beginning with `KTX` or `ktx` are reserved by the specification.
     * Use this when the value is not a UTF-8 string.
     *
     * @param key - UTF-8 metadata key. Must not be empty.
     * @param value - Raw value bytes stored for `key`.
     * @returns {@link KtxErrorCode.Success}, or the libktx error. libktx
     * returns {@link KtxErrorCode.InvalidValue} when `key` is empty.
     *
     * @example
     * ```ts
     * const bytes = new Uint8Array([1, 2, 3, 4]);
     * texture.addKVPairByte("MyApp.customData", bytes);
     * ```
     */
    addKVPairByte(key: string, value: ArrayBufferView): KtxErrorCode;

    /**
     * Removes a key-value pair from the texture's KTX2 metadata.
     *
     * Has no effect when `key` is not present. After removal the pair is no
     * longer included in {@link Ktx2Texture.writeToMemory}.
     *
     * @param key - Metadata key to remove.
     */
    deleteKVPair(key: string): void;

    /**
     * Returns the string value of a key-value pair in the texture's KTX2 metadata.
     *
     * Suitable for values written with {@link Ktx2Texture.addKVPairString}
     * or string metadata already present in a loaded file. Binary values
     * written with {@link Ktx2Texture.addKVPairByte} are not returned as
     * meaningful strings.
     *
     * @param key - Metadata key to look up.
     * @returns The string value, or `undefined` when `key` is not found.
     *
     * @example
     * ```ts
     * const writer = texture.findKeyValue("KTXwriter");
     * ```
     */
    findKeyValue(key: string): string | undefined;

    /**
     * Finds a key/value entry and returns its value as raw bytes, like
     * `ktxHashList_FindValue`.
     *
     * Use this for binary values or to keep the trailing NUL of a string
     * value. {@link Ktx2Texture.kvData} decodes every value as a string.
     *
     * The lookup is live, so it sees {@link Ktx2Texture.addKVPairString},
     * {@link Ktx2Texture.addKVPairByte}, and {@link Ktx2Texture.deleteKVPair}.
     * The result is a copy and stays valid after the texture is deleted.
     * libktx prints `ERROR: failed to findKeyValue` to the console when the key
     * is missing.
     *
     * @param key - The key to find.
     * @returns The value bytes, or `undefined` when the key is missing.
     *
     * @example
     * ```ts
     * const orientation = texture.findKeyValueBytes("KTXorientation");
     * ```
     */
    findKeyValueBytes(key: string): Uint8Array | undefined;

    /**
     * Releases the native texture.
     *
     * Do not use the texture, or views returned by
     * {@link Ktx2Texture.getImage} and {@link Ktx2Texture.writeToMemory},
     * after this call.
     */
    delete(): void;
}
