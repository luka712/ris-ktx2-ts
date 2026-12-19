import { type IKtxBasisParams } from "./IKtxBasisParams";
import { KtxTranscodeFlags } from "./KtxTranscodeFlags";
import { KtxTranscodeFormat } from "./KtxTranscodeFormat";
import { VkFormat } from "./VkFormat";
import type { TextureFormatInfo } from "./TextureFormatInfo";
import type { KtxErrorCode } from "./KtxErrorCode";
import type { IKtxAstcParams } from "./IKtxAstcParams";
import type { KtxAstcBlockDimension } from "./KtxAstcBlockDimension";
import type { KtxAstcQualityLevel } from "./KtxAstcQualityLevel";
import type { IKtx2Factory } from "./IKtx2Factory";
import type { IKtxWebGLUploadResult } from "./IKtxWebGLUploadResult";
import type { IKtxWebGPUUploadResult } from "./IKtxWebGPUUploadResult";
import type { KtxSupercompressionScheme } from "./KtxSupercompressionScheme";
import type { KtxDFTransfer } from "./KtxDFTransfer";
import type { IGPUUploadParams } from "./IGPUUploadParams";
import type { IKtxLevelIndex } from "./KtxLevelIndex";
import type {IConvertCompactParams} from "./IConvertCompactParams";

/**
 * A KTX2 texture backed by a native libktx texture.
 *
 * Every {@link IKtx2Factory} method returns this interface. The texture owns
 * native memory inside the WebAssembly module, so call
 * {@link IKtx2Texture.delete} when you no longer need it.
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
 *         texture.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.NONE);
 *     }
 *     const pixels = texture.getImage(0).slice();
 * } finally {
 *     texture.delete();
 * }
 * ```
 */
export interface IKtx2Texture {

    /**
     * Source of the texture.
     *
     * For {@link IKtx2Factory.loadAsync} this is the URL string, or the
     * `name` of the `File`. A copy keeps the value of its source.
     * Textures from {@link IKtx2Factory.create} and
     * {@link IKtx2Factory.createFromBuffer} leave it `undefined`.
     */
    readonly filePath?: string;

    /** Width of the base mip level, in pixels. */
    readonly baseWidth: number;

    /** Height of the base mip level, in pixels. */
    readonly baseHeight: number;

    /**
     * Depth of the base mip level, in pixels.
     *
     * For loaded textures this is the KTX2 header `pixelDepth`, where `0`
     * means the texture is not 3D. Textures from
     * {@link IKtx2Factory.create} report `0` as well, because this factory
     * creates 2D textures, 2D arrays, and cubemaps.
     */
    readonly baseDepth: number;

    /**
     * Size in bytes of the data type used for endianness conversion
     * (the KTX2 header `typeSize`).
     *
     * `1` for 8-bit formats and for block-compressed formats. For loaded
     * textures this is the raw header value. Textures from
     * {@link IKtx2Factory.create} report `1`, the type size of the supported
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
     * Key-value metadata stored in the KTX2 file.
     *
     * For textures loaded from a KTX2 file this is the key/value data
     * block, read at load time. Keys and values are decoded as UTF-8, and a
     * trailing NUL is stripped from each string value. The result does not
     * update after {@link IKtx2Texture.addKVPairString},
     * {@link IKtx2Texture.addKVPairByte}, or
     * {@link IKtx2Texture.deleteKVPair}. Textures from
     * {@link IKtx2Factory.create} report an empty object until they are
     * written and loaded from a buffer.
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
     * A copy read from the file at load time. Unlike libktx, it does not
     * change after {@link IKtx2Texture.compressBasis},
     * {@link IKtx2Texture.transcodeBasis}, or the other compress calls.
     * Empty for textures from {@link IKtx2Factory.create}.
     */
    readonly dfd: Uint32Array;


    /**
     * The level index from the file header, one entry per mip level with
     * level 0 first (libktx `ktxTexture2._private->_levelIndex`). A file with
     * `levelCount` 0 has one entry.
     *
     * Offsets are from the start of the file, as stored. libktx rebases them
     * to its in-memory image data; {@link IKtx2Texture.getImageOffset} gives
     * offsets on that basis.
     *
     * Read at load time and not updated after transcoding, compression, or
     * deflate. Empty for textures from {@link IKtx2Factory.create}.
     */
    readonly levelIndex: readonly IKtxLevelIndex[];

    /**
     * The supercompression global data, such as the BasisLZ codebooks of an
     * ETC1S texture (libktx `ktxTexture2._private->_supercompressionGlobalData`).
     *
     * A copy read from the file at load time; empty when the file has none.
     * It does not change after {@link IKtx2Texture.compressBasis},
     * {@link IKtx2Texture.transcodeBasis}, or deflate. Empty for textures
     * from {@link IKtx2Factory.create}.
     */
    readonly supercompressionGlobalData: Uint8Array;

    /**
     * Whether the image data is Basis Universal (ETC1S or UASTC) and must be
     * transcoded before it can be read or uploaded to a GPU.
     *
     * Becomes `true` after {@link IKtx2Texture.compressBasis} and `false`
     * after a successful {@link IKtx2Texture.transcodeBasis}.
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
     * not `0`. Textures from {@link IKtx2Factory.create} take it from
     * {@link IKtxTextureCreateInfo.isArray}.
     */
    readonly isArray: boolean;

    /**
     * Whether the texture is a cubemap.
     *
     * For loaded textures this is `true` when the KTX2 header `faceCount` is
     * `6`. Textures from {@link IKtx2Factory.create} take it from
     * {@link IKtxTextureCreateInfo.isCubemap}.
     */
    readonly isCubemap: boolean;

    /** Number of faces in the texture. */
    readonly numFaces: number;

    /**
     * Vulkan format of the current image data.
     *
     * Basis Universal data reports {@link VkFormat.UNDEFINED}. After
     * {@link IKtx2Texture.transcodeBasis} it reports the format of the
     * transcoded data, for example {@link VkFormat.BC7_UNORM_BLOCK}, or the
     * sRGB variant for sRGB textures.
     */
    readonly vkFormat: VkFormat;

    /**
     * Supercompression scheme applied to the texture's image data.
     *
     * Reports the scheme currently stored in the native KTX texture:
     * - {@link KtxSupercompressionScheme.NONE}: No supercompression.
     * - {@link KtxSupercompressionScheme.BASIS_LZ}: Basis Universal LZ supercompression
     *   used with ETC1S data.
     * - {@link KtxSupercompressionScheme.ZSTD}: Zstandard lossless supercompression.
     * - {@link KtxSupercompressionScheme.ZLIB}: Zlib lossless supercompression.
     *
     * The value reflects changes made by {@link IKtx2Texture.compressBasis},
     * {@link IKtx2Texture.deflateZstd}, and {@link IKtx2Texture.deflateZlib}.
     *
     * @remarks
     * This property describes the KTX container's supercompression scheme,
     * not the GPU texture format. For example, a BC7 texture can use
     * {@link KtxSupercompressionScheme.ZSTD} supercompression.
     */
    readonly supercompressionScheme: KtxSupercompressionScheme;

    /**
     * Transfer function (OETF) from the texture's data format descriptor.
     *
     * {@link KtxDFTransfer.SRGB} means the color data is sRGB-encoded and
     * should be uploaded with an sRGB format, {@link KtxDFTransfer.LINEAR}
     * means it is linear. Textures created with {@link IKtx2Factory.create}
     * take it from their `vkFormat` (for example `R8G8B8A8_SRGB` is sRGB).
     */
    readonly oetf: KtxDFTransfer;

    /**
     * Transcodes Basis Universal data to a GPU block format or to RGBA32.
     *
     * Supported targets: {@link KtxTranscodeFormat.ETC1_RGB},
     * {@link KtxTranscodeFormat.ETC2_RGBA}, {@link KtxTranscodeFormat.ETC},
     * {@link KtxTranscodeFormat.BC1_RGB}, {@link KtxTranscodeFormat.BC3_RGBA},
     * {@link KtxTranscodeFormat.BC1_OR_3}, {@link KtxTranscodeFormat.BC4_R},
     * {@link KtxTranscodeFormat.BC5_RG}, {@link KtxTranscodeFormat.BC7_RGBA},
     * {@link KtxTranscodeFormat.ETC2_EAC_R11}, {@link KtxTranscodeFormat.ETC2_EAC_RG11},
     * {@link KtxTranscodeFormat.ASTC_4X4_RGBA}, {@link KtxTranscodeFormat.RGBA32},
     * {@link KtxTranscodeFormat.RGB565}, {@link KtxTranscodeFormat.BGR565}, and
     * {@link KtxTranscodeFormat.RGBA4444}. Any other target returns
     * {@link KtxErrorCode.UNSUPPORTED_FEATURE}.
     *
     * `transcodeFlags` is passed to libktx as is. Combine
     * {@link KtxTranscodeFlags} values with bitwise OR.
     *
     * After success, the image data is in the target format,
     * {@link IKtx2Texture.vkFormat} reports it, and
     * {@link IKtx2Texture.needsTranscoding} is `false`.
     *
     * @param transcodeFormat - Target format.
     * @param transcodeFlags - Transcode options. Pass {@link KtxTranscodeFlags.NONE} for none.
     * @returns {@link KtxErrorCode.SUCCESS}, or the libktx error. libktx
     * returns {@link KtxErrorCode.INVALID_OPERATION} when the texture is not
     * Basis Universal data, for example because it was already transcoded.
     * Returns {@link KtxErrorCode.UNSUPPORTED_FEATURE} when `transcodeFormat`
     * is not one of the supported targets, and {@link KtxErrorCode.INVALID_VALUE}
     * when `transcodeFlags` has bits libktx does not define.
     *
     * @example
     * ```ts
     * if (texture.needsTranscoding) {
     *     const result = texture.transcodeBasis(KtxTranscodeFormat.BC7_RGBA, KtxTranscodeFlags.NONE);
     *     if (result !== KtxErrorCode.SUCCESS) {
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
     * {@link IKtx2Texture.needsTranscoding} is `true`, and the texture must be
     * transcoded before {@link IKtx2Texture.getImage} or a GPU upload.
     *
     * See {@link IKtxBasisParams} for the settings and the defaults this
     * package applies.
     *
     * @param basisParams - ETC1S or UASTC encoder settings.
     * @returns {@link KtxErrorCode.SUCCESS}, or the libktx error. libktx
     * returns {@link KtxErrorCode.INVALID_OPERATION} when the texture cannot
     * be encoded, for example because it is already supercompressed or
     * block-compressed. Returns {@link KtxErrorCode.INVALID_VALUE} when
     * {@link IKtxBasisParams.inputSwizzle} or {@link IKtxBasisParams.uastcFlags}
     * is not valid.
     *
     * @example
     * ```ts
     * // ETC1S: small files, lower quality.
     * texture.compressBasis({ qualityLevel: 128, compressionLevel: 2 });
     *
     * // UASTC: larger files, higher quality.
     * texture.compressBasis({ uastc: true, uastcFlags: KtxUastcFlags.LEVEL_SLOWER, uastcRDO: true });
     * ```
     */
    compressBasis(basisParams: IKtxBasisParams): KtxErrorCode;

    /**
     * Encodes the image data as ASTC.
     *
     * The texture must hold uncompressed data, such as a texture from
     * {@link IKtx2Factory.create} with its images set. The data is replaced
     * in place: afterward {@link IKtx2Texture.vkFormat} is the matching ASTC
     * format (for example `ASTC_6X6_SRGB_BLOCK` for an sRGB texture and
     * {@link KtxAstcBlockDimension.D6x6}), {@link IKtx2Texture.dataSize} is the
     * compressed size, and {@link IKtx2Texture.needsTranscoding} is `false`.
     *
     * See {@link IKtxAstcParams} for the settings and defaults.
     *
     * @param astcParams - ASTC encoder settings. Omit for 4×4 blocks at
     * {@link KtxAstcQualityLevel.MEDIUM}.
     * @returns {@link KtxErrorCode.SUCCESS}, or the libktx error. libktx
     * returns {@link KtxErrorCode.INVALID_OPERATION} when the texture cannot
     * be encoded, for example because it is already block-compressed or
     * supercompressed. Returns {@link KtxErrorCode.INVALID_VALUE} when
     * {@link IKtxAstcParams.inputSwizzle}, {@link IKtxAstcParams.blockDimension},
     * {@link IKtxAstcParams.mode}, or {@link IKtxAstcParams.qualityLevel} is
     * not valid.
     *
     * @example
     * ```ts
     * texture.compressAstc({ blockDimension: KtxAstcBlockDimension.D6x6, qualityLevel: KtxAstcQualityLevel.THOROUGH });
     * ```
     */
    compressAstc(astcParams?: IKtxAstcParams): KtxErrorCode;

    /**
     * Converts uncompressed RGBA8 image data to a compact packed format.
     *
     * The texture must hold {@link VkFormat.R8G8B8A8_UNORM} or
     * {@link VkFormat.R8G8B8A8_SRGB} data. Every mip level, layer, and face
     * is converted. After success, {@link IKtx2Texture.vkFormat} is
     * {@link IConvertCompactParams.vkFormat}, each pixel is 2 bytes, and
     * {@link IKtx2Texture.typeSize} is `2`.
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
     * @returns {@link KtxErrorCode.SUCCESS}, or an error. Returns
     * {@link KtxErrorCode.INVALID_VALUE} when `vkFormat` is not a supported
     * compact format, and {@link KtxErrorCode.INVALID_OPERATION} when the
     * texture still needs transcoding or is not RGBA8.
     *
     * @example
     * ```ts
     * const result = texture.convertCompact({ vkFormat: VkFormat.R4G4B4A4_UNORM_PACK16 });
     * if (result !== KtxErrorCode.SUCCESS) {
     *     throw new Error(`convertCompact failed: ${KtxErrorCode[result]}`);
     * }
     * ```
     */
    convertCompact(compactParams: IConvertCompactParams): KtxErrorCode;

    /**
     * Decodes ASTC image data back to uncompressed RGBA8.
     *
     * Afterward {@link IKtx2Texture.vkFormat} is an `R8G8B8A8` format.
     *
     * @returns {@link KtxErrorCode.SUCCESS}, or the libktx error, for example
     * {@link KtxErrorCode.INVALID_OPERATION} when the texture is not ASTC.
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
     * @throws {Error} When {@link IKtx2Texture.needsTranscoding} is `true`
     * (call {@link IKtx2Texture.transcodeBasis} first), or when libktx returns
     * no image, for example for a level that does not exist.
     *
     * @example
     * ```ts
     * const baseLevel = texture.getImage(0, 0, 0).slice();
     * ```
     */
    getImage(level?: number, layer?: number, faceSlice?: number): Uint8Array;

    /**
     * Returns the size in bytes of all the images in the specified mip level.
     *
     * For arrays, this is the size of all layers in the level, for cubemaps,
     * the size of all faces in the level, and for 3D textures, the size of
     * all depth slices in the level.
     *
     * For textures loaded from a KTX2 file this is the level index
     * `uncompressedByteLength`, the length of the image data after
     * supercompression decode. The index `byteLength` is the stored size,
     * which may be smaller when the file uses a supercompression scheme
     * such as Zstd.
     *
     * The value is read from the file's level index at load time. It does
     * not update after {@link IKtx2Texture.transcodeBasis},
     * {@link IKtx2Texture.compressBasis}, or deflate. Textures from
     * {@link IKtx2Factory.create} have no level index until they are
     * written and loaded from a buffer.
     *
     * @param level - Mip level. `0` is the base level.
     * @returns The size of every image in the level, in bytes.
     */
    getLevelSize(level: number): number;

    /**
     * Offset of one image within the texture's image data, in bytes, as
     * `ktxTexture2_GetImageOffset` computes it.
     *
     * Image data starts with the smallest mip level, so the offset is
     * relative to {@link IKtx2Texture.levelIndex} entry `numLevels - 1`, not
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
     * @throws {TypeError} For textures from {@link IKtx2Factory.create},
     * which have no level index.
     *
     * @example
     * ```ts
     * const offset = texture.getImageOffset(0, 0, 2);
     * ```
     */
    getImageOffset(level: number, layer: number, faceSlice: number): number;

    /**
     * Returns the block layout of a Vulkan format.
     *
     * Uses {@link TextureFormatInfo.fromVkFormat}, so it supports the same
     * formats. Pass {@link IKtx2Texture.vkFormat} to size the texture's current
     * data, including after {@link IKtx2Texture.transcodeBasis}.
     *
     * @param format - Vulkan format.
     * @returns Block width, height, depth, and byte size for `format`.
     * @throws {Error} When `format` is not a format
     * {@link TextureFormatInfo.fromVkFormat} can size, for example
     * {@link VkFormat.UNDEFINED} on Basis Universal data that is not transcoded yet.
     *
     * @example
     * ```ts
     * const info = texture.getTextureFormatInfo(texture.vkFormat);
     * const bytesPerRow = info.getAlignedBytesPerRow(texture.baseWidth);
     * ```
     */
    getTextureFormatInfo(format: VkFormat): TextureFormatInfo;

    /**
     * Creates an independent copy of the native texture.
     *
     * The copy keeps {@link IKtx2Texture.filePath} and
     * {@link IKtx2Texture.numLevels}. Delete the copy separately.
     *
     * @returns The copied texture.
     */
    createCopy(): IKtx2Texture;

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
     * @returns {@link KtxErrorCode.SUCCESS}, or the libktx error. libktx
     * returns {@link KtxErrorCode.INVALID_OPERATION} when the size does not
     * match, the image does not exist, the texture was created with
     * {@link KtxCreateStorage.NO_STORAGE}, or the data is supercompressed.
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
     * @returns {@link KtxErrorCode.SUCCESS}, or the libktx error. libktx
     * returns {@link KtxErrorCode.INVALID_OPERATION} when the data is already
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
     * @returns {@link KtxErrorCode.SUCCESS}, or the libktx error. libktx
     * returns {@link KtxErrorCode.INVALID_OPERATION} when the data is already
     * supercompressed, for example with Basis Universal ETC1S or a previous deflate.
     */
    deflateZstd(compressionLevel: number): KtxErrorCode;

    /**
     * Creates a WebGL texture from this texture's data in the WebGL context
     * passed to {@link IKtx2Factory.initializeAsync} as
     * `preinitializedWebGLContext`.
     *
     * Upload uncompressed or block-compressed data, for example after
     * {@link IKtx2Texture.transcodeBasis} or {@link IKtx2Texture.compressAstc}.
     * The GPU must support the format. Check
     * {@link IKtxWebGLUploadResult.error}: `0` (`gl.NO_ERROR`) means success.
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
     * {@link IKtx2Factory.initializeAsync}, or while
     * {@link IKtx2Texture.needsTranscoding} is `true`.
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
    glUpload(): IKtxWebGLUploadResult;

    /**
     * Creates a 2D, 2D array, or cubemap WebGPU texture with every mip level of this texture, on
     * the device passed to {@link IKtx2Factory.initializeAsync} as
     * `preinitializedGPUDevice`.
     *
     * Upload uncompressed or block-compressed data, for example after
     * {@link IKtx2Texture.transcodeBasis} or {@link IKtx2Texture.compressAstc}.
     * The device must have the compression feature for the format enabled,
     * for example `texture-compression-bc` for BC7. WebGPU reports a missing
     * feature as a device validation error, not as a throw. Check
     * {@link IKtxWebGPUUploadResult.error}: `0` means success.
     *
     * @param params - Optional settings, such as the texture usage.
     * @returns The upload result. {@link IKtxWebGPUUploadResult.error} is `0` on
     * success, {@link IKtxWebGPUUploadResult.object} is the created `GPUTexture`,
     * and {@link IKtxWebGPUUploadResult.target} is `"2d"`, `"2d-array"`, or `"cube"`.
     * @throws {Error} When no device was passed to
     * {@link IKtx2Factory.initializeAsync}, while
     * {@link IKtx2Texture.needsTranscoding} is `true`, when the format has no
     * WebGPU equivalent, or when a block-compressed texture's size is not a
     * multiple of its block size.
     *
     * @example
     * ```ts
     * await factory.initializeAsync({ preinitializedGPUDevice: device });
     * texture.transcodeBasis(KtxTranscodeFormat.BC7_RGBA, KtxTranscodeFlags.NONE);
     * const result = texture.gpuUpload();
     * if (result.error !== 0) throw new Error(`gpuUpload failed: ${result.error}`);
     * const gpuTexture = result.object!;
     * ```
     */
    gpuUpload(params?: IGPUUploadParams): IKtxWebGPUUploadResult;

    /**
     * Adds a string key-value pair to the texture's KTX2 metadata.
     *
     * Metadata is written with {@link IKtx2Texture.writeToMemory}. Keys that
     * begin with `KTX` or `ktx` are reserved by the KTX2 specification; use
     * them only for defined keys such as `KTXorientation` or `KTXwriter`.
     * KTX2 requires unique keys: call {@link IKtx2Texture.deleteKVPair} before
     * adding again if the key may already exist.
     *
     * @param key - UTF-8 metadata key. Must not be empty.
     * @param value - UTF-8 string value stored for `key`.
     * @returns {@link KtxErrorCode.SUCCESS}, or the libktx error. libktx
     * returns {@link KtxErrorCode.INVALID_VALUE} when `key` is empty.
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
     * Same rules as {@link IKtx2Texture.addKVPairString}: metadata is written
     * with {@link IKtx2Texture.writeToMemory}, keys must be unique, and keys
     * beginning with `KTX` or `ktx` are reserved by the specification.
     * Use this when the value is not a UTF-8 string.
     *
     * @param key - UTF-8 metadata key. Must not be empty.
     * @param value - Raw value bytes stored for `key`.
     * @returns {@link KtxErrorCode.SUCCESS}, or the libktx error. libktx
     * returns {@link KtxErrorCode.INVALID_VALUE} when `key` is empty.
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
     * longer included in {@link IKtx2Texture.writeToMemory}.
     *
     * @param key - Metadata key to remove.
     */
    deleteKVPair(key: string): void;

    /**
     * Returns the string value of a key-value pair in the texture's KTX2 metadata.
     *
     * Suitable for values written with {@link IKtx2Texture.addKVPairString}
     * or string metadata already present in a loaded file. Binary values
     * written with {@link IKtx2Texture.addKVPairByte} are not returned as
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
     * value. {@link IKtx2Texture.kvData} decodes every value as a string.
     *
     * The lookup is live, so it sees {@link IKtx2Texture.addKVPairString},
     * {@link IKtx2Texture.addKVPairByte}, and {@link IKtx2Texture.deleteKVPair}.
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
     * {@link IKtx2Texture.getImage} and {@link IKtx2Texture.writeToMemory},
     * after this call.
     */
    delete(): void;
}
