import { Mapper } from "./Mapper";
import type { IKtx2Texture } from "./IKtx2Texture";
import type { IKtxTextureCreateInfo } from "./IKtxTextureCreateInfo";
import { VkFormat } from "./VkFormat";
import type { IKtxBasisParams } from "./IKtxBasisParams";
import { KtxTranscodeFormat } from "./KtxTranscodeFormat";
import { KtxTranscodeFlags } from "./KtxTranscodeFlags";
import { KtxErrorCode } from "./KtxErrorCode";
import { KtxUastcFlags } from "./KtxUastcFlags";
import { TextureFormatInfo } from "./TextureFormatInfo";
import type { IKtxAstcParams } from "./IKtxAstcParams";
import { KtxAstcQualityLevel } from "./KtxAstcQualityLevel";
import { KtxAstcEncoderMode } from "./KtxAstcEncoderMode";
import { KtxAstcBlockDimension } from "./KtxAstcBlockDimension";
import type { IKtxWebGLUploadResult } from "./IKtxWebGLUploadResult";
import type { IKtxWebGPUUploadResult } from "./IKtxWebGPUUploadResult";
import type { IGPUUploadParams } from "./IGPUUploadParams";
import { WebGPUTextureLoader } from "./WebGPUTextureLoader";
import { KtxSupercompressionScheme } from "./KtxSupercompressionScheme";
import type { KtxDFTransfer } from "./KtxDFTransfer";
import type {IKtxLevelIndex} from "./KtxLevelIndex";
import type {IConvertCompactParams} from "./IConvertCompactParams";
import {CompactConverter} from "./CompactConverter";

// KTX2 header byte offsets for fields libktx's Embind texture does not expose.
const TYPE_SIZE_OFFSET = 16;
const PIXEL_DEPTH_OFFSET = 28;
const LAYER_COUNT_OFFSET = 32;
const FACE_COUNT_OFFSET = 36;
const LEVEL_COUNT_OFFSET = 40;
const SUPERCOMPRESSION_SCHEME_OFFSET = 44;
const LEVEL_INDICES_OFFSET = 80;
const DFD_BYTE_OFFSET_OFFSET = 48;
const DFD_BYTE_LENGTH_OFFSET = 52;
const KVD_BYTE_OFFSET_OFFSET = 56;
const KVD_BYTE_LENGTH_OFFSET = 60;
const SGD_BYTE_OFFSET_OFFSET = 64;
const SGD_BYTE_LENGTH_OFFSET = 72;

/**
 * libktx-backed implementation of {@link IKtx2Texture}. Create instances
 * through {@link Ktx2Factory}.
 * @internal
 */
export class Ktx2Texture implements IKtx2Texture {

    /**
     * KTX2 metadata key for animation timing on array textures.
     *
     * Value is 12 bytes: three little-endian `Uint32` fields
     * (`duration`, `timescale`, `loopCount`). Frame duration in seconds is
     * `duration / timescale`. `loopCount` `0` loops forever. Use
     * {@link IKtx2Texture.addKVPairByte}.
     */
    public static readonly ANIMDATA_KEY = "KTXanimData";

    /**
     * KTX2 metadata key for the logical texture-axis orientation.
     *
     * Value is a string such as `rd` (right, down) for 2D and cubemaps.
     * Use {@link IKtx2Texture.addKVPairString}.
     */
    public static readonly ORIENTATION_KEY = "KTXorientation";

    /**
     * KTX2 metadata key for the desired RGBA component swizzle.
     *
     * Value is a four-character string from `r`, `g`, `b`, `a`, `0`, and `1`,
     * for example `rg01`. Use {@link IKtx2Texture.addKVPairString}.
     */
    public static readonly SWIZZLE_KEY = "KTXswizzle";

    /**
     * KTX2 metadata key identifying the tool that wrote the file.
     *
     * Value is a UTF-8 string such as `ris-ktx2-ts`. Use
     * {@link IKtx2Texture.addKVPairString}.
     */
    public static readonly WRITER_KEY = "KTXwriter";

    /**
     * KTX2 metadata key for non-default encode and supercompression options.
     *
     * Value is a UTF-8 string of writer options, for example
     * `--uastc --zcmp 5`. Requires {@link Ktx2Texture.WRITER_KEY} to be set
     * as well. Use {@link IKtx2Texture.addKVPairString}.
     */
    public static readonly WRITER_SCPARAMS_KEY = "KTXwriterScParams";

    /** Device for {@link Ktx2Texture.gpuUpload}, set by `Ktx2Factory.initializeAsync`. */
    public static gpuDevice?: GPUDevice;

    // @ts-ignore
    private readonly _ktxLib: any;

    // @ts-ignore
    private _ktxTexture: any;

    private _numLevels = 0;

    private _levelIndices: IKtxLevelIndex[] = [];

    private _kvData: {[id:string]: string} = {};

    private _dfd: Uint32Array = new Uint32Array(0);

    private _supercompressionGlobalData: Uint8Array = new Uint8Array(0);

    /**
     * libktx's Embind texture does not expose the scheme, so it is read from
     * the file header and updated by the compress and deflate calls.
     */
    private _supercompressionScheme = KtxSupercompressionScheme.NONE;
    private _numLayers = 1;
    private _numFaces = 1;
    private _isArray = false;
    private _isCubemap = false;
    private _baseDepth = 0;
    private _typeSize = 1;

    /**
     * Wraps a native libktx texture.
     * @param ktxLib - The libktx module.
     * @param ktxTexture - The native libktx texture.
     * @param data - Source of `numLevels`, `numLayers`, `numFaces`, `baseDepth`, and `typeSize`: the KTX2 file bytes
     * (read from the header), the create info, or the texture being copied.
     * @param filePath - URL or file name the texture was loaded from.
     */
    constructor(ktxLib: any,
        ktxTexture: any,
        data: ArrayBufferView<ArrayBufferLike> | IKtxTextureCreateInfo | Ktx2Texture,
        filePath?: string) {
        this._ktxLib = ktxLib;
        this._ktxTexture = ktxTexture;
        this.filePath = filePath;

        if (data instanceof Ktx2Texture) {
            // Copy: keep the source's metadata.
            this._numLevels = data._numLevels;
            this._numLayers = data._numLayers;
            this._numFaces = data._numFaces;
            this._isArray = data._isArray;
            this._isCubemap = data._isCubemap;
            this._baseDepth = data._baseDepth;
            this._typeSize = data._typeSize;
            this._levelIndices = data._levelIndices;
            this._kvData = data._kvData;
            this._dfd = data._dfd;
            this._supercompressionGlobalData = data._supercompressionGlobalData;
            this._supercompressionScheme = data._supercompressionScheme;
        } else if (ArrayBuffer.isView(data)) {
            // File bytes: read the header (little-endian).
            const header = new DataView(data.buffer, data.byteOffset, data.byteLength);
            this._typeSize = header.getUint32(TYPE_SIZE_OFFSET, true);
            this._baseDepth = header.getUint32(PIXEL_DEPTH_OFFSET, true);
            this._numLayers = header.getUint32(LAYER_COUNT_OFFSET, true);
            this._isArray = this._numLayers !== 0;
            this._numFaces = header.getUint32(FACE_COUNT_OFFSET, true);
            this._isCubemap = this._numFaces === 6;
            this._numLevels = header.getUint32(LEVEL_COUNT_OFFSET, true);
            this._supercompressionScheme = Mapper.mapSupercompressionScheme(header.getUint32(SUPERCOMPRESSION_SCHEME_OFFSET, true));
            this._levelIndices = this._readLevelIndices(data);
            this._kvData = this._readKvData(data);
            this._dfd = this._readDfd(data);
            this._supercompressionGlobalData = this._readSupercompressionGlobalData(data);
        } else {
            // Create info. This factory only creates 2D, 2D array, and cubemap
            // textures: pixelDepth is 0, and typeSize is 1 for RGBA8.
            this._numLevels = (data as IKtxTextureCreateInfo).numLevels ?? 0;
            this._numLayers = (data as { numLayers?: number }).numLayers ?? 1;
            this._numFaces = (data as IKtxTextureCreateInfo).numFaces ?? 1;
            this._isArray = (data as { isArray?: boolean }).isArray ?? false;
            this._isCubemap = (data as { isCubemap?: boolean }).isCubemap ?? false;
            this._baseDepth = 0;
            this._typeSize = 1;
        }
    }

    private _readLevelIndices(data: ArrayBufferView) : IKtxLevelIndex[] {
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        // levelCount 0 still has one level index entry.
        const count = Math.max(1, this._numLevels);
        const levelIndices: IKtxLevelIndex[] = [];
        for (let i = 0; i < count; i++) {
            const offset = LEVEL_INDICES_OFFSET + i * 24;
            levelIndices.push({
                byteOffset: view.getBigUint64(offset, true),
                byteLength: view.getBigUint64(offset + 8, true),
                uncompressedByteLength: view.getBigUint64(offset + 16, true),
            });
        }
        return levelIndices;
    }

    private _readKvData(data: ArrayBufferView): {[id:string]: string} {
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        const kvdOffset = view.getUint32(KVD_BYTE_OFFSET_OFFSET, true);
        const kvdLength = view.getUint32(KVD_BYTE_LENGTH_OFFSET, true);
        const kvData: { [id: string]: string } = {};
        if (!kvdLength) {
            return kvData;
        }

        let pos = kvdOffset;
        const end = kvdOffset + kvdLength;
        const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

        // Each entry: u32 keyAndValueByteLength, key, NUL, value, padding to 4 bytes.
        while (pos < end) {
            const entryEnd = pos + Uint32Array.BYTES_PER_ELEMENT + view.getUint32(pos, true);
            pos += Uint32Array.BYTES_PER_ELEMENT;

            let key = "";
            let value = "";

            // Key is NUL terminated.
            while (true) {
                const letter = bytes[pos++];
                if (letter === 0) {
                    break;
                }
                key += String.fromCharCode(letter);
            }

            // Value is the rest of the entry. Text values end with a NUL.
            while (pos < entryEnd) {
                value += String.fromCharCode(bytes[pos++]);
            }
            if (value.endsWith("\0")) {
                value = value.slice(0, -1);
            }

            kvData[key] = value;

            // Handle any padding. It is 4 byte padded.
            pos = (pos + 3) & ~3;
        }

        return kvData;
    }

    /** Copies the DFD as 32-bit words, starting with `dfdTotalSize`, like libktx `ktxTexture2.pDfd`. */
    private _readDfd(data: ArrayBufferView): Uint32Array {
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        const dfdOffset = view.getUint32(DFD_BYTE_OFFSET_OFFSET, true);
        const dfd = new Uint32Array(view.getUint32(DFD_BYTE_LENGTH_OFFSET, true) / 4);
        for (let i = 0; i < dfd.length; i++) {
            dfd[i] = view.getUint32(dfdOffset + i * 4, true);
        }
        return dfd;
    }

    /** Copies the supercompression global data (libktx `_supercompressionGlobalData`). */
    private _readSupercompressionGlobalData(data: ArrayBufferView): Uint8Array {
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        const sgdOffset = Number(view.getBigUint64(SGD_BYTE_OFFSET_OFFSET, true));
        const sgdLength = Number(view.getBigUint64(SGD_BYTE_LENGTH_OFFSET, true));
        return new Uint8Array(data.buffer, data.byteOffset + sgdOffset, sgdLength).slice();
    }

    /** @inheritdoc */
    public readonly filePath?: string;

    /** @inheritdoc */
    public get baseWidth(): number {
        return this._ktxTexture.baseWidth;
    }

    /** @inheritdoc */
    public get baseHeight(): number {
        return this._ktxTexture.baseHeight;
    }

    /** @inheritdoc */
    public get baseDepth(): number {
        return this._baseDepth;
    }

    /** @inheritdoc */
    public get typeSize(): number {
        return this._typeSize;
    }

    /** @inheritdoc */
    public get dataSize(): number {
        return this._ktxTexture.dataSize;
    }

    /** @inheritdoc */
    public get kvData(): {[id:string]: string} {
        return this._kvData;
    }

    /** @inheritdoc */
    public get dfd(): Uint32Array {
        return this._dfd;
    }

    /** @inheritdoc */
    public get levelIndex(): readonly IKtxLevelIndex[] {
        return this._levelIndices;
    }

    /** @inheritdoc */
    public get supercompressionGlobalData(): Uint8Array {
        return this._supercompressionGlobalData;
    }

    /** @inheritDoc */
    public get vkFormat(): VkFormat {
        return this._ktxTexture.vkFormat;
    }

    /** @inheritdoc */
    public get needsTranscoding(): boolean {
        return this._ktxTexture.needsTranscoding;
    }

    /** @inheritdoc */
    public get numLevels() {
        return this._numLevels;
    }

    /** @inheritdoc */
    public get numLayers(): number {
        return this._numLayers;
    }

    /** @inheritdoc */
    public get isArray(): boolean {
        return this._isArray;
    }

    /** @inheritdoc */
    public get isCubemap(): boolean {
        return this._isCubemap;
    }

    /** @inheritdoc */
    public get numFaces(): number {
        return this._numFaces;
    }

    /** @inheritDoc */
    public get supercompressionScheme(): KtxSupercompressionScheme {
        return this._supercompressionScheme;
    }

    /** @inheritDoc */
    public get oetf(): KtxDFTransfer {
        return Mapper.mapTransferFunction(this._ktxTexture.oetf);
    }

    /** @inheritDoc */
    public compressAstc(astcParams: IKtxAstcParams = {}): KtxErrorCode {
        // Validate and map before allocating the Embind object, so a failed
        // map does not leak it.
        const blockDimension = Mapper.mapAstcBlockDimension(
            this._ktxLib, astcParams.blockDimension ?? KtxAstcBlockDimension.D4x4);
        const mode = Mapper.mapAstcEncoderMode(
            this._ktxLib, astcParams.mode ?? KtxAstcEncoderMode.DEFAULT);
        const qualityLevel = Mapper.mapAstcQuality(
            this._ktxLib, astcParams.qualityLevel ?? KtxAstcQualityLevel.MEDIUM);
        const inputSwizzle = astcParams.inputSwizzle !== undefined
            ? Mapper.mapInputSwizzle(astcParams.inputSwizzle)
            : undefined;
        if (blockDimension === undefined || mode === undefined || qualityLevel === undefined
            || (astcParams.inputSwizzle !== undefined && inputSwizzle === undefined)) {
            return KtxErrorCode.INVALID_VALUE;
        }

        const ktxAstcParams = new this._ktxLib.astcParams();
        try {
            ktxAstcParams.verbose = astcParams.verbose === true;

            // libktx defaults to one thread; only pass larger values.
            if (astcParams.threadCount && astcParams.threadCount > 1) {
                ktxAstcParams.threadCount = astcParams.threadCount;
            }

            if (astcParams.normalMap !== undefined) {
                ktxAstcParams.normalMap = astcParams.normalMap;
            }

            if (inputSwizzle !== undefined) {
                ktxAstcParams.inputSwizzle = inputSwizzle;
            }

            ktxAstcParams.blockDimension = blockDimension;
            ktxAstcParams.mode = mode;
            ktxAstcParams.qualityLevel = qualityLevel;

            return Mapper.mapErrorCodeFromKtxLib(this._ktxTexture.compressAstc(ktxAstcParams));
        } finally {
            // astcParams is an Embind object and must be freed explicitly.
            ktxAstcParams.delete?.();
        }
    }

    /** @inheritDoc */
    public decodeAstc(): KtxErrorCode {
        return Mapper.mapErrorCodeFromKtxLib(this._ktxTexture.decodeAstc());
    }

    /** @inheritDoc */
    public getImage(level = 0, layer = 0, faceSlice = 0): Uint8Array {
        if (this.needsTranscoding) {
            throw new Error("getImage: the texture holds Basis Universal data. Call transcodeBasis first.");
        }
        const image = this._ktxTexture.getImage(level, layer, faceSlice);
        if (!image) {
            throw new Error(`getImage: libktx returned no image for level ${level}, layer ${layer}, faceSlice ${faceSlice}.`);
        }
        return image;
    }

    /** @inheritdoc */
    public getLevelSize(level: number): number {
        return Number(this._levelIndices[level].uncompressedByteLength);
    }

    /** @inheritdoc */
    public getImageOffset(level: number, layer: number, faceSlice: number): number {
        // Same as ktxTexture2_GetImageOffset, which fails for supercompressed data.
        if (this._supercompressionScheme !== KtxSupercompressionScheme.NONE) {
            throw new Error("getImageOffset: the texture is supercompressed, so image offsets are not known.");
        }
        // libktx rebases offsets to the smallest level, which is first in the data.
        const firstLevelFileOffset = this._levelIndices[this._levelIndices.length - 1].byteOffset;
        const entry = this._levelIndices[level];
        // All layers, faces, and slices of a level are the same size.
        const layerSize = Number(entry.uncompressedByteLength) / Math.max(1, this._numLayers);
        const imageSize = layerSize / (this._isCubemap ? this._numFaces : Math.max(1, this._baseDepth >> level));
        return Number(entry.byteOffset - firstLevelFileOffset) + layer * layerSize + faceSlice * imageSize;
    }

    /** @inheritDoc */
    public compressBasis(basisParams: IKtxBasisParams): KtxErrorCode {
        const ktxBasisParams = new this._ktxLib.basisParams();

        try {
            ktxBasisParams.verbose = basisParams.verbose === true;

            // libktx defaults to one thread; only pass larger values.
            if (basisParams.threadCount && basisParams.threadCount > 1) {
                ktxBasisParams.threadCount = basisParams.threadCount;
            }

            if (basisParams.normalMap !== undefined) {
                ktxBasisParams.normalMap = basisParams.normalMap;
            }

            if (basisParams.inputSwizzle !== undefined) {
                const inputSwizzle = Mapper.mapInputSwizzle(basisParams.inputSwizzle);
                if (inputSwizzle === undefined) {
                    return KtxErrorCode.INVALID_VALUE;
                }
                ktxBasisParams.inputSwizzle = inputSwizzle;
            }

            if (basisParams.uastc === true) {
                // UASTC: the level comes from uastcFlags. compressionLevel and
                // qualityLevel are ETC1S-only and are not set.
                ktxBasisParams.uastc = true;
                const uastcFlags = Mapper.mapUastcFlags(
                    this._ktxLib,
                    basisParams.uastcFlags ?? KtxUastcFlags.LEVEL_DEFAULT,
                );
                if (uastcFlags === undefined) {
                    return KtxErrorCode.INVALID_VALUE;
                }
                ktxBasisParams.uastcFlags = uastcFlags;
                ktxBasisParams.uastcRDO = basisParams.uastcRDO ?? false;
                ktxBasisParams.uastcRDOQualityScalar = basisParams.uastcRDOQualityScalar ?? 1;
            } else {
                // ETC1S
                ktxBasisParams.uastc = false;
                ktxBasisParams.noSSE = true; // Forbid SSE. Ignored when the CPU has no SSE.
                ktxBasisParams.qualityLevel = basisParams.qualityLevel ?? 128;
                ktxBasisParams.compressionLevel = basisParams.compressionLevel ?? 2;
            }

            const errorCode = Mapper.mapErrorCodeFromKtxLib(this._ktxTexture.compressBasis(ktxBasisParams));
            if (errorCode === KtxErrorCode.SUCCESS) {
                // ETC1S is stored BasisLZ-supercompressed; UASTC is not.
                this._supercompressionScheme = basisParams.uastc === true
                    ? KtxSupercompressionScheme.NONE
                    : KtxSupercompressionScheme.BASIS_LZ;
            }
            return errorCode;
        } finally {
            // basisParams is an Embind object and must be freed explicitly.
            ktxBasisParams.delete?.();
        }
    }

    /** @inheritDoc */
    public transcodeBasis(transcodeFormat: KtxTranscodeFormat, transcodeFlags: KtxTranscodeFlags): KtxErrorCode {

        const transcodeTarget = this._ktxLib.TranscodeTarget;
        let ktxTranscodeFormat = null;

        // Must have at least 1 format.
        if (transcodeFormat == KtxTranscodeFormat.BC7_RGBA) {
            ktxTranscodeFormat = transcodeTarget.BC7_RGBA;
        } else if (transcodeFormat == KtxTranscodeFormat.ASTC_4X4_RGBA) {
            ktxTranscodeFormat = transcodeTarget.ASTC_4x4_RGBA;
        } else if (transcodeFormat == KtxTranscodeFormat.BC3_RGBA) {
            ktxTranscodeFormat = transcodeTarget.BC3_RGBA;
        } else if (transcodeFormat == KtxTranscodeFormat.ETC2_RGBA) {
            ktxTranscodeFormat = transcodeTarget.ETC2_RGBA;
        } else if (transcodeFormat == KtxTranscodeFormat.RGBA32) {
            ktxTranscodeFormat = transcodeTarget.RGBA32;
        } else if (transcodeFormat == KtxTranscodeFormat.ETC1_RGB) {
            ktxTranscodeFormat = transcodeTarget.ETC1_RGB;
        } else if (transcodeFormat == KtxTranscodeFormat.BC1_RGB) {
            ktxTranscodeFormat = transcodeTarget.BC1_RGB;
        } else if (transcodeFormat == KtxTranscodeFormat.ETC) {
            ktxTranscodeFormat = transcodeTarget.ETC;
        } else if (transcodeFormat == KtxTranscodeFormat.BC1_OR_3) {
            ktxTranscodeFormat = transcodeTarget.BC1_OR_3;
        } else if (transcodeFormat == KtxTranscodeFormat.BC4_R) {
            ktxTranscodeFormat = transcodeTarget.BC4_R;
        } else if (transcodeFormat == KtxTranscodeFormat.BC5_RG) {
            ktxTranscodeFormat = transcodeTarget.BC5_RG;
        } else if (transcodeFormat == KtxTranscodeFormat.ETC2_EAC_R11) {
            ktxTranscodeFormat = transcodeTarget.EAC_R11;
        } else if (transcodeFormat == KtxTranscodeFormat.ETC2_EAC_RG11) {
            ktxTranscodeFormat = transcodeTarget.EAC_RG11;
        } else if (transcodeFormat == KtxTranscodeFormat.RGB565) {
            ktxTranscodeFormat = transcodeTarget.RGB565;
        } else if (transcodeFormat == KtxTranscodeFormat.BGR565) {
            ktxTranscodeFormat = transcodeTarget.BGR565;
        } else if (transcodeFormat == KtxTranscodeFormat.RGBA4444) {
            ktxTranscodeFormat = transcodeTarget.RGBA4444;
        } else {
            console.error(`Unsupported transcodeFormat: ${KtxTranscodeFormat[transcodeFormat] ?? transcodeFormat}`);
            return KtxErrorCode.UNSUPPORTED_FEATURE;
        }

        const ktxTranscodeFlags = Mapper.mapTranscodeFlags(transcodeFlags);
        if (ktxTranscodeFlags === undefined) {
            return KtxErrorCode.INVALID_VALUE;
        }

        return Mapper.mapErrorCodeFromKtxLib(this._ktxTexture.transcodeBasis(ktxTranscodeFormat, ktxTranscodeFlags));
    }

    /** @inheritDoc */
    public getTextureFormatInfo(format: VkFormat): TextureFormatInfo {
        try {
            return TextureFormatInfo.fromVkFormat(format);
        } catch {
            throw new Error(`Unrecognized texture format for ${VkFormat[format] ?? format}`);
        }
    }

    /** @inheritDoc */
    public convertCompact(compactParams: IConvertCompactParams): KtxErrorCode {
        const vkFormat = compactParams.vkFormat;

        if (!(vkFormat === VkFormat.R4G4B4A4_UNORM_PACK16
            || vkFormat === VkFormat.R5G6B5_UNORM_PACK16
            || vkFormat === VkFormat.R5G5B5A1_UNORM_PACK16)) {
            console.error(`convertCompact: unsupported VkFormat ${VkFormat[vkFormat] ?? vkFormat}`);
            return KtxErrorCode.INVALID_VALUE;
        }

        if (this.needsTranscoding) {
            console.error("convertCompact: the texture holds Basis Universal data. Call transcodeBasis first.");
            return KtxErrorCode.INVALID_OPERATION;
        }

        if (this.vkFormat !== VkFormat.R8G8B8A8_UNORM && this.vkFormat !== VkFormat.R8G8B8A8_SRGB) {
            console.error(`convertCompact: source format must be RGBA8, got ${VkFormat[this.vkFormat] ?? this.vkFormat}`);
            return KtxErrorCode.INVALID_OPERATION;
        }

        let destTexture: any;
        try {
            destTexture = this._createNativeTexture(Mapper.mapVkFormat(this._ktxLib, vkFormat));
        } catch (error) {
            console.error(`convertCompact: ${errorMessage(error)}`);
            return KtxErrorCode.INVALID_OPERATION;
        }

        try {
            const levels = Math.max(1, this._numLevels);
            const layers = this._isArray ? Math.max(1, this._numLayers) : 1;
            const faces = this._isCubemap ? Math.max(1, this._numFaces) : Math.max(1, this._baseDepth);

            for (let level = 0; level < levels; level++) {
                for (let layer = 0; layer < layers; layer++) {
                    for (let faceSlice = 0; faceSlice < faces; faceSlice++) {
                        const data = this.getImage(level, layer, faceSlice);
                        if (data.byteLength % 4 !== 0) {
                            throw new Error(`image at level ${level}, layer ${layer}, faceSlice ${faceSlice} is not RGBA8`);
                        }
                        const packed = CompactConverter.convert(data, vkFormat);
                        const errorCode = Mapper.mapErrorCodeFromKtxLib(
                            destTexture.setImageFromMemory(level, layer, faceSlice, packed),
                        );
                        if (errorCode !== KtxErrorCode.SUCCESS) {
                            destTexture.delete?.();
                            return errorCode;
                        }
                    }
                }
            }

            this._copyKeyValuesTo(destTexture);

            const previous = this._ktxTexture;
            this._ktxTexture = destTexture;
            this._typeSize = 2;
            this._supercompressionScheme = KtxSupercompressionScheme.NONE;
            this._supercompressionGlobalData = new Uint8Array(0);
            previous.delete?.();
            return KtxErrorCode.SUCCESS;
        } catch (error) {
            destTexture.delete?.();
            console.error(`convertCompact: ${errorMessage(error)}`);
            return KtxErrorCode.INVALID_OPERATION;
        }
    }

    /**
     * Creates an empty native texture with the same dimensions as this one
     * and `vkFormat`.
     */
    private _createNativeTexture(vkFormat: unknown): any {
        const createInfo = new this._ktxLib.textureCreateInfo();
        try {
            const is3d = this._baseDepth > 1;
            createInfo.baseWidth = this.baseWidth;
            createInfo.baseHeight = this.baseHeight;
            createInfo.vkFormat = vkFormat;
            createInfo.baseDepth = is3d ? this._baseDepth : 1;
            createInfo.numDimensions = is3d ? 3 : 2;
            createInfo.numLevels = Math.max(1, this._numLevels);
            createInfo.numLayers = this._isArray ? Math.max(1, this._numLayers) : 1;
            createInfo.numFaces = this._isCubemap ? Math.max(1, this._numFaces) : 1;
            createInfo.isArray = this._isArray;
            createInfo.isCubemap = this._isCubemap;
            createInfo.generateMipmaps = false;
            return new this._ktxLib.texture(createInfo, this._ktxLib.TextureCreateStorageEnum.ALLOC_STORAGE);
        } finally {
            createInfo.delete?.();
        }
    }

    /** Copies live KTX2 metadata from this texture onto `destTexture`. */
    private _copyKeyValuesTo(destTexture: any): void {
        const bytes = this.writeToMemory();
        const keys = Object.keys(this._readKvData(bytes));
        for (const key of keys) {
            const value = this.findKeyValueBytes(key);
            if (value) {
                destTexture.addKVPairByte(key, value);
            }
        }
    }

    /** @inheritDoc */
    public createCopy(): IKtx2Texture {
        const copy = this._ktxTexture.createCopy();
        return new Ktx2Texture(this._ktxLib, copy, this, this.filePath);
    }

    /** @inheritDoc */
    public setImageFromMemory(level: number, layer: number, faceSlice: number, imageData: ArrayBufferView): KtxErrorCode {
        return Mapper.mapErrorCodeFromKtxLib(this._ktxTexture.setImageFromMemory(level, layer, faceSlice, imageData));
    }

    /** @inheritDoc */
    public writeToMemory(): ArrayBufferView {
        return this._ktxTexture.writeToMemory();
    }

    /** @inheritDoc */
    public deflateZlib(compressionLevel: number): KtxErrorCode {
        const errorCode = Mapper.mapErrorCodeFromKtxLib(this._ktxTexture.deflateZLIB(compressionLevel));
        if (errorCode === KtxErrorCode.SUCCESS) {
            this._supercompressionScheme = KtxSupercompressionScheme.ZLIB;
        }
        return errorCode;
    }

    /** @inheritDoc */
    public deflateZstd(compressionLevel: number): KtxErrorCode {
        const errorCode = Mapper.mapErrorCodeFromKtxLib(this._ktxTexture.deflateZstd(compressionLevel));
        if (errorCode === KtxErrorCode.SUCCESS) {
            this._supercompressionScheme = KtxSupercompressionScheme.ZSTD;
        }
        return errorCode;
    }

    /** @inheritDoc */
    public glUpload(): IKtxWebGLUploadResult {
        if (!this._ktxLib.GL?.currentContext) {
            throw new Error("glUpload: no WebGL context. Pass preinitializedWebGLContext to Ktx2Factory.initializeAsync first.");
        }
        if (this.needsTranscoding) {
            throw new Error("glUpload: the texture holds Basis Universal data. Call transcodeBasis first.");
        }
        const ktxGlUpload = this._ktxTexture.glUpload();
        return {
            error: ktxGlUpload.error ?? 0,
            object: ktxGlUpload.object ?? undefined,
            target: ktxGlUpload.target ?? 0,
        };
    }

    /** @inheritDoc */
    public gpuUpload(params: IGPUUploadParams = {}): IKtxWebGPUUploadResult {
        if (!Ktx2Texture.gpuDevice) {
            throw new Error("gpuUpload: no GPUDevice. Pass preinitializedGPUDevice to Ktx2Factory.initializeAsync first.");
        }
        if (this.needsTranscoding) {
            throw new Error("gpuUpload: the texture holds Basis Universal data. Call transcodeBasis first.");
        }
        const object = WebGPUTextureLoader.load(Ktx2Texture.gpuDevice, this, params);
        const target: GPUTextureViewDimension = this.isCubemap
            ? "cube"
            : this.numLayers > 1
                ? "2d-array"
                : "2d";
        return {
            error: 0,
            object,
            target,
        };
    }

    /** @inheritDoc */
    public addKVPairString(key: string, value: string): KtxErrorCode {
        return Mapper.mapErrorCodeFromKtxLib(this._ktxTexture.addKVPairString(key, value));
    }

    /** @inheritDoc */
    public addKVPairByte(key: string, value: ArrayBufferView): KtxErrorCode {
        return Mapper.mapErrorCodeFromKtxLib(this._ktxTexture.addKVPairByte(key, value));
    }

    /** @inheritDoc */
    public deleteKVPair(key: string): void {
        this._ktxTexture.deleteKVPair(key);
    }

    /** @inheritDoc */
    public findKeyValue(key: string): string | undefined {
        // libktx returns a Uint8Array, or null when the key is missing.
        // String values are UTF-8 with a trailing NUL.
        const data = this._ktxTexture.findKeyValue(key) as Uint8Array | null | undefined;
        if (!data) {
            return undefined;
        }
        const end = data[data.length - 1] === 0 ? data.length - 1 : data.length;
        return new TextDecoder().decode(data.subarray(0, end));
    }

    /** @inheritdoc */
    public findKeyValueBytes(key: string): Uint8Array | undefined {
        // libktx returns a view of the value in WebAssembly memory, or null.
        const data = this._ktxTexture.findKeyValue(key) as Uint8Array | null | undefined;
        return data ? data.slice() : undefined;
    }

    /** @inheritDoc */
    public delete(): void {
        this._ktxTexture.delete();
    }
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}


