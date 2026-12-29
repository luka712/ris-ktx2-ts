import { Mapper } from "./mapper";
import type { Ktx2Texture } from "./ktx2-texture";
import type { KtxTextureCreateInfo } from "./ktx-texture-create-info";
import { VkFormat } from "./vk-format";
import type { KtxBasisParams } from "./ktx-basis-params";
import { KtxTranscodeFormat } from "./ktx-transcode-format";
import { KtxTranscodeFlags } from "./ktx-transcode-flags";
import { KtxErrorCode } from "./ktx-error-code";
import { KtxUastcFlags } from "./ktx-uastc-flags";
import type { KtxAstcParams } from "./ktx-astc-params";
import { KtxAstcQualityLevel } from "./ktx-astc-quality-level";
import { KtxAstcEncoderMode } from "./ktx-astc-encoder-mode";
import { KtxAstcBlockDimension } from "./ktx-astc-block-dimension";
import type { KtxWebGLUploadResult } from "./ktx-webgl-upload-result";
import type { KtxWebGPUUploadResult } from "./ktx-webgpu-upload-result";
import type { GPUUploadParams } from "./gpu-upload-params";
import { KtxSupercompressionScheme } from "./ktx-supercompression-scheme";
import type { KtxDFTransfer } from "./ktx-df-transfer";
import type { KtxDFModel } from "./ktx-df-model";
import type { KtxDFPrimaries } from "./ktx-df-primaries";
import type {KtxLevelIndex} from "./ktx-level-index";
import type {ConvertCompactParams} from "./convert-compact-params";
import {CompactConverter} from "./compact-converter";
import type {Ktx2Texture as RisKtx2Texture, RisKtx2Module} from "../ris_ktx2.mjs";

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
 * libktx-backed implementation of {@link Ktx2Texture}. Create instances
 * through {@link Ktx2Factory}.
 * @internal
 */
export class Ktx2TextureImpl implements Ktx2Texture {

    /**
     * KTX2 metadata key for animation timing on array textures.
     *
     * Value is 12 bytes: three little-endian `Uint32` fields
     * (`duration`, `timescale`, `loopCount`). Frame duration in seconds is
     * `duration / timescale`. `loopCount` `0` loops forever. Use
     * {@link Ktx2Texture.addKVPairByte}.
     */
    public static readonly ANIMDATA_KEY = "KTXanimData";

    /**
     * KTX2 metadata key for the logical texture-axis orientation.
     *
     * Value is a string such as `rd` (right, down) for 2D and cubemaps.
     * Use {@link Ktx2Texture.addKVPairString}.
     */
    public static readonly ORIENTATION_KEY = "KTXorientation";

    /**
     * KTX2 metadata key for the desired RGBA component swizzle.
     *
     * Value is a four-character string from `r`, `g`, `b`, `a`, `0`, and `1`,
     * for example `rg01`. Use {@link Ktx2Texture.addKVPairString}.
     */
    public static readonly SWIZZLE_KEY = "KTXswizzle";

    /**
     * KTX2 metadata key identifying the tool that wrote the file.
     *
     * Value is a UTF-8 string such as `ris-ktx2-ts`. Use
     * {@link Ktx2Texture.addKVPairString}.
     */
    public static readonly WRITER_KEY = "KTXwriter";

    /**
     * KTX2 metadata key for non-default encode and supercompression options.
     *
     * Value is a UTF-8 string of writer options, for example
     * `--uastc --zcmp 5`. Requires {@link Ktx2TextureImpl.WRITER_KEY} to be set
     * as well. Use {@link Ktx2Texture.addKVPairString}.
     */
    public static readonly WRITER_SCPARAMS_KEY = "KTXwriterScParams";

    /** WebGL context for {@link Ktx2TextureImpl.glUpload}, set by `Ktx2Factory.initializeAsync`. */
    public static glContext?: WebGL2RenderingContext | WebGLRenderingContext;

    /** Device for {@link Ktx2TextureImpl.gpuUpload}, set by `Ktx2Factory.initializeAsync`. */
    public static gpuDevice?: GPUDevice;

    private readonly ktxLib: RisKtx2Module;

    private ktxTexture: RisKtx2Texture;

    private levelCount = 0;

    private levelIndexEntries: KtxLevelIndex[] = [];

    private keyValueData: {[id:string]: string} = {};

    private dfdData: Uint32Array = new Uint32Array(0);

    private supercompressionData: Uint8Array = new Uint8Array(0);

    /**
     * libktx's Embind texture does not expose the scheme, so it is read from
     * the file header and updated by the compress and deflate calls.
     */
    private scheme = KtxSupercompressionScheme.None;
    private layerCount = 1;
    private faceCount = 1;
    private arrayTexture = false;
    private cubemapTexture = false;
    private depth = 0;
    private headerTypeSize = 1;

    /**
     * Wraps a native libktx texture.
     * @param ktxLib - The libktx module.
     * @param ktxTexture - The native libktx texture.
     * @param data - Source of `numLevels`, `numLayers`, `numFaces`, `baseDepth`, and `typeSize`: the KTX2 file bytes
     * (read from the header), the create info, or the texture being copied.
     * @param filePath - URL or file name the texture was loaded from.
     */
    constructor(ktxLib: RisKtx2Module,
        ktxTexture: RisKtx2Texture,
        data: ArrayBufferView<ArrayBufferLike> | KtxTextureCreateInfo | Ktx2TextureImpl,
        filePath?: string) {
        this.ktxLib = ktxLib;
        this.ktxTexture = ktxTexture;
        this.filePath = filePath;

        if (data instanceof Ktx2TextureImpl) {
            // Copy: keep the source's metadata.
            this.levelCount = data.levelCount;
            this.layerCount = data.layerCount;
            this.faceCount = data.faceCount;
            this.arrayTexture = data.arrayTexture;
            this.cubemapTexture = data.cubemapTexture;
            this.depth = data.depth;
            this.headerTypeSize = data.headerTypeSize;
            this.levelIndexEntries = data.levelIndexEntries;
            this.keyValueData = { ...data.keyValueData };
            this.dfdData = data.dfdData;
            this.supercompressionData = data.supercompressionData;
            this.scheme = data.scheme;
        } else if (ArrayBuffer.isView(data)) {
            // File bytes: read the header (little-endian).
            const header = new DataView(data.buffer, data.byteOffset, data.byteLength);
            this.headerTypeSize = header.getUint32(TYPE_SIZE_OFFSET, true);
            this.depth = header.getUint32(PIXEL_DEPTH_OFFSET, true);
            this.layerCount = header.getUint32(LAYER_COUNT_OFFSET, true);
            this.arrayTexture = this.layerCount !== 0;
            this.faceCount = header.getUint32(FACE_COUNT_OFFSET, true);
            this.cubemapTexture = this.faceCount === 6;
            this.levelCount = header.getUint32(LEVEL_COUNT_OFFSET, true);
            this.scheme = Mapper.mapSupercompressionScheme(header.getUint32(SUPERCOMPRESSION_SCHEME_OFFSET, true));
            this.levelIndexEntries = this.readLevelIndices(data);
            this.keyValueData = this.readKvData(data);
            this.dfdData = this.readDfd(data);
            this.supercompressionData = this.readSupercompressionGlobalData(data);
        } else {
            const createInfo = data as KtxTextureCreateInfo;
            this.levelCount = createInfo.numLevels ?? 0;
            this.layerCount = createInfo.numLayers ?? 1;
            this.faceCount = createInfo.numFaces ?? 1;
            this.arrayTexture = createInfo.isArray ?? false;
            this.cubemapTexture = createInfo.isCubemap ?? false;
            const depth = createInfo.baseDepth ?? 1;
            this.depth = depth > 1 || createInfo.numDimensions === 3 ? depth : 0;
            this.headerTypeSize = 1;
        }
    }

    private readLevelIndices(data: ArrayBufferView) : KtxLevelIndex[] {
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        // levelCount 0 still has one level index entry.
        const count = Math.max(1, this.levelCount);
        const levelIndices: KtxLevelIndex[] = [];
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

    private readKvData(data: ArrayBufferView): {[id:string]: string} {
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
    private readDfd(data: ArrayBufferView): Uint32Array {
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        const dfdOffset = view.getUint32(DFD_BYTE_OFFSET_OFFSET, true);
        const dfd = new Uint32Array(view.getUint32(DFD_BYTE_LENGTH_OFFSET, true) / 4);
        for (let i = 0; i < dfd.length; i++) {
            dfd[i] = view.getUint32(dfdOffset + i * 4, true);
        }
        return dfd;
    }

    /** Copies the supercompression global data (libktx `supercompressionData`). */
    private readSupercompressionGlobalData(data: ArrayBufferView): Uint8Array {
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        const sgdOffset = Number(view.getBigUint64(SGD_BYTE_OFFSET_OFFSET, true));
        const sgdLength = Number(view.getBigUint64(SGD_BYTE_LENGTH_OFFSET, true));
        return new Uint8Array(data.buffer, data.byteOffset + sgdOffset, sgdLength).slice();
    }

    /** @inheritdoc */
    public readonly filePath?: string;

    /** @inheritdoc */
    public get baseWidth(): number {
        return this.ktxTexture.getWidth();
    }

    /** @inheritdoc */
    public get baseHeight(): number {
        return this.ktxTexture.getHeight();
    }

    /** @inheritdoc */
    public get baseDepth(): number {
        return this.depth;
    }

    /** @inheritdoc */
    public get typeSize(): number {
        return this.headerTypeSize;
    }

    /** @inheritdoc */
    public get dataSize(): number {
        return this.ktxTexture.getDataSize();
    }

    /** @inheritdoc */
    public get kvData(): {[id:string]: string} {
        return this.keyValueData;
    }

    /** @inheritdoc */
    public get dfd(): Uint32Array {
        return this.dfdData;
    }

    /** @inheritdoc */
    public get levelIndex(): readonly KtxLevelIndex[] {
        return this.levelIndexEntries;
    }

    /** @inheritdoc */
    public get supercompressionGlobalData(): Uint8Array {
        return this.supercompressionData;
    }

    /** @inheritDoc */
    public get vkFormat(): VkFormat {
        return this.ktxTexture.getVkFormat();
    }

    /** @inheritdoc */
    public get needsTranscoding(): boolean {
        return this.ktxTexture.needsTranscoding();
    }

    /** @inheritdoc */
    public get numLevels() {
        return this.levelCount;
    }

    /** @inheritdoc */
    public get numLayers(): number {
        return this.layerCount;
    }

    /** @inheritdoc */
    public get isArray(): boolean {
        return this.arrayTexture;
    }

    /** @inheritdoc */
    public get isCubemap(): boolean {
        return this.cubemapTexture;
    }

    /** @inheritdoc */
    public get numFaces(): number {
        return this.faceCount;
    }

    /** @inheritDoc */
    public get supercompressionScheme(): KtxSupercompressionScheme {
        return this.scheme;
    }

    /** @inheritDoc */
    public get oetf(): KtxDFTransfer {
        return Mapper.mapTransferFunction(this.ktxTexture.getTransferFunction());
    }

    /** @inheritDoc */
    public setOetf(oetf: KtxDFTransfer): KtxErrorCode {
        const value = Mapper.mapTransferFunctionToKtxLib(this.ktxLib, oetf);
        if (value === undefined) {
            return KtxErrorCode.InvalidValue;
        }
        const errorCode = Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.setTransferFunction(value));
        if (errorCode === KtxErrorCode.Success) {
            this.dfdData = this.readNativeDfd();
        }
        return errorCode;
    }

    /** @inheritDoc */
    public setPrimaries(primaries: KtxDFPrimaries): KtxErrorCode {
        const value = Mapper.mapPrimariesToKtxLib(this.ktxLib, primaries);
        if (value === undefined) {
            return KtxErrorCode.InvalidValue;
        }
        const errorCode = Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.setPrimaries(value));
        if (errorCode === KtxErrorCode.Success) {
            this.dfdData = this.readNativeDfd();
        }
        return errorCode;
    }

    private readNativeDfd(): Uint32Array {
        const bytes = this.ktxTexture.getDfd();
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const dfd = new Uint32Array(bytes.byteLength / 4);
        for (let i = 0; i < dfd.length; i++) {
            dfd[i] = view.getUint32(i * 4, true);
        }
        return dfd;
    }

    /** @inheritDoc */
    public get isCompressed(): boolean {
        return this.ktxTexture.isCompressed();
    }

    /** @inheritDoc */
    public get numDimensions(): number {
        return this.ktxTexture.getNumDimensions();
    }

    /** @inheritDoc */
    public get colorModel(): KtxDFModel {
        return Mapper.mapColorModel(this.ktxTexture.getColorModel());
    }

    /** @inheritDoc */
    public get primaries(): KtxDFPrimaries {
        return Mapper.mapPrimaries(this.ktxTexture.getPrimaries());
    }

    /** @inheritDoc */
    public get premultipliedAlpha(): boolean {
        return this.ktxTexture.getPremultipliedAlpha();
    }

    /** @inheritDoc */
    public get numComponents(): number {
        return this.ktxTexture.getNumComponents();
    }

    /** @inheritDoc */
    public get generateMipmaps(): boolean {
        return this.ktxTexture.getGenerateMipmaps();
    }

    // libktx reads orientation and video info from the key/value data only
    // when a file is loaded. Read the current key/value data so edits and
    // copies are reflected. libktx 4.4.2 also stores a pointer instead of the
    // KTXanimData values, so decode those bytes here.
    /** @inheritDoc */
    public get orientation(): string {
        const orientation = this.findKeyValue(Ktx2TextureImpl.ORIENTATION_KEY);
        return orientation ?? "rdo".slice(0, this.ktxTexture.getNumDimensions());
    }

    private readAnimData(): Uint8Array | null {
        if (!this.ktxTexture.isArray()) {
            return null;
        }
        const data = this.ktxTexture.findValue(Ktx2TextureImpl.ANIMDATA_KEY);
        return data !== null && data.byteLength === 12 ? data : null;
    }

    private readAnimField(offset: number): number {
        const data = this.readAnimData();
        return data === null ? 0 : new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(offset, true);
    }

    /** @inheritDoc */
    public get isVideo(): boolean {
        return this.readAnimData() !== null;
    }

    /** @inheritDoc */
    public get duration(): number {
        return this.readAnimField(0);
    }

    /** @inheritDoc */
    public get timescale(): number {
        return this.readAnimField(4);
    }

    /** @inheritDoc */
    public get loopcount(): number {
        return this.readAnimField(8);
    }

    /** @inheritDoc */
    public get dataSizeUncompressed(): number {
        return this.ktxTexture.getDataSizeUncompressed();
    }

    /** @inheritDoc */
    public get elementSize(): number {
        return this.ktxTexture.getElementSize();
    }

    /** @inheritDoc */
    public get componentSize(): number {
        return this.ktxTexture.getComponentInfo()?.componentSize ?? 0;
    }

    /** @inheritDoc */
    public getData(): Uint8Array {
        return this.ktxTexture.getData();
    }

    /** @inheritDoc */
    public getRowPitch(level: number): number {
        return this.ktxTexture.getRowPitch(level);
    }

    /** @inheritDoc */
    public getImageSize(level: number): number {
        return this.ktxTexture.getImageSize(level);
    }

    /** @inheritDoc */
    public compressAstc(astcParams: KtxAstcParams = {}): KtxErrorCode {
        // Validate and map before allocating the Embind object, so a failed
        // map does not leak it.
        const blockDimension = Mapper.mapAstcBlockDimension(
            astcParams.blockDimension ?? KtxAstcBlockDimension.D4x4);
        const mode = Mapper.mapAstcEncoderMode(
            astcParams.mode ?? KtxAstcEncoderMode.Default);
        const qualityLevel = Mapper.mapAstcQuality(
            astcParams.qualityLevel ?? KtxAstcQualityLevel.Medium);
        const inputSwizzle = astcParams.inputSwizzle !== undefined
            ? Mapper.mapInputSwizzle(astcParams.inputSwizzle)
            : undefined;
        if (blockDimension === undefined || mode === undefined || qualityLevel === undefined
            || (astcParams.inputSwizzle !== undefined && inputSwizzle === undefined)) {
            return KtxErrorCode.InvalidValue;
        }

        const ktxAstcParams = new this.ktxLib.AstcParams();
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

            // AstcParams enum fields take Embind enum member objects; a plain number is ignored.
            ktxAstcParams.blockDimension = this.ktxLib.AstcBlockDimension[KtxAstcBlockDimension[blockDimension] as keyof RisKtx2Module["AstcBlockDimension"]];
            ktxAstcParams.mode = this.ktxLib.AstcEncoderMode[KtxAstcEncoderMode[mode] as keyof RisKtx2Module["AstcEncoderMode"]];
            const qualityName = (Object.keys(KtxAstcQualityLevel) as Array<keyof RisKtx2Module["AstcQualityLevel"]>)
                .find((name) => KtxAstcQualityLevel[name as keyof typeof KtxAstcQualityLevel] === (astcParams.qualityLevel ?? KtxAstcQualityLevel.Medium));
            ktxAstcParams.qualityLevel = this.ktxLib.AstcQualityLevel[qualityName ?? "Medium"];

            return Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.compressAstcEx(ktxAstcParams));
        } finally {
            // astcParams is an Embind object and must be freed explicitly.
            ktxAstcParams.delete?.();
        }
    }

    /** @inheritDoc */
    public decodeAstc(): KtxErrorCode {
        return Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.decodeAstc());
    }

    /** @inheritDoc */
    public getImage(level = 0, layer = 0, faceSlice = 0): Uint8Array {
        if (this.needsTranscoding) {
            throw new Error("getImage: the texture holds Basis Universal data. Call transcodeBasis first.");
        }
        const image = this.ktxTexture.getImage(level, layer, faceSlice);
        if (!image) {
            throw new Error(`getImage: libktx returned no image for level ${level}, layer ${layer}, faceSlice ${faceSlice}.`);
        }
        return image;
    }

    /** @inheritdoc */
    public getLevelSize(level: number): number {
        return Number(this.levelIndexEntries[level].uncompressedByteLength);
    }

    /** @inheritdoc */
    public getImageOffset(level: number, layer: number, faceSlice: number): number {
        // Same as ktxTexture2_GetImageOffset, which fails for supercompressed data.
        if (this.scheme !== KtxSupercompressionScheme.None) {
            throw new Error("getImageOffset: the texture is supercompressed, so image offsets are not known.");
        }
        // libktx rebases offsets to the smallest level, which is first in the data.
        const firstLevelFileOffset = this.levelIndexEntries[this.levelIndexEntries.length - 1].byteOffset;
        const entry = this.levelIndexEntries[level];
        // All layers, faces, and slices of a level are the same size.
        const layerSize = Number(entry.uncompressedByteLength) / Math.max(1, this.layerCount);
        const imageSize = layerSize / (this.cubemapTexture ? this.faceCount : Math.max(1, this.depth >> level));
        return Number(entry.byteOffset - firstLevelFileOffset) + layer * layerSize + faceSlice * imageSize;
    }

    /** @inheritDoc */
    public compressBasis(basisParams: KtxBasisParams): KtxErrorCode {
        const ktxBasisParams = new this.ktxLib.BasisParams();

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
                    return KtxErrorCode.InvalidValue;
                }
                ktxBasisParams.inputSwizzle = inputSwizzle;
            }

            if (basisParams.uastc === true) {
                // UASTC: the level comes from uastcFlags. compressionLevel and
                // qualityLevel are ETC1S-only and are not set.
                ktxBasisParams.uastc = true;
                const uastcFlags = Mapper.mapUastcFlags(
                    basisParams.uastcFlags ?? KtxUastcFlags.LevelDefault,
                );
                if (uastcFlags === undefined) {
                    return KtxErrorCode.InvalidValue;
                }
                ktxBasisParams.uastcFlags = uastcFlags;
                ktxBasisParams.uastcRDO = basisParams.uastcRDO ?? false;
                ktxBasisParams.uastcRDOQualityScalar = basisParams.uastcRDOQualityScalar ?? 1;
            } else {
                // ETC1S
                ktxBasisParams.uastc = false;
                ktxBasisParams.qualityLevel = basisParams.qualityLevel ?? 128;
                ktxBasisParams.compressionLevel = basisParams.compressionLevel ?? 2;
            }

            const errorCode = Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.compressBasisEx(ktxBasisParams));
            if (errorCode === KtxErrorCode.Success) {
                // ETC1S is stored BasisLZ-supercompressed; UASTC is not.
                this.scheme = basisParams.uastc === true
                    ? KtxSupercompressionScheme.None
                    : KtxSupercompressionScheme.BasisLz;
            }
            return errorCode;
        } finally {
            // basisParams is an Embind object and must be freed explicitly.
            ktxBasisParams.delete?.();
        }
    }

    /** @inheritDoc */
    public transcodeBasis(transcodeFormat: KtxTranscodeFormat, transcodeFlags: KtxTranscodeFlags): KtxErrorCode {

        const transcodeTarget = this.ktxLib.TranscodeFormat;
        let ktxTranscodeFormat = null;

        // Must have at least 1 format.
        if (transcodeFormat == KtxTranscodeFormat.BC7_RGBA) {
            ktxTranscodeFormat = transcodeTarget.BC7_RGBA;
        } else if (transcodeFormat == KtxTranscodeFormat.ASTC_4x4_RGBA) {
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
            ktxTranscodeFormat = transcodeTarget.ETC2_EAC_R11;
        } else if (transcodeFormat == KtxTranscodeFormat.ETC2_EAC_RG11) {
            ktxTranscodeFormat = transcodeTarget.ETC2_EAC_RG11;
        } else if (transcodeFormat == KtxTranscodeFormat.RGB565) {
            ktxTranscodeFormat = transcodeTarget.RGB565;
        } else if (transcodeFormat == KtxTranscodeFormat.BGR565) {
            ktxTranscodeFormat = transcodeTarget.BGR565;
        } else if (transcodeFormat == KtxTranscodeFormat.RGBA4444) {
            ktxTranscodeFormat = transcodeTarget.RGBA4444;
        } else {
            console.error(`Unsupported transcodeFormat: ${KtxTranscodeFormat[transcodeFormat] ?? transcodeFormat}`);
            return KtxErrorCode.UnsupportedFeature;
        }

        const ktxTranscodeFlags = Mapper.mapTranscodeFlags(transcodeFlags);
        if (ktxTranscodeFlags === undefined) {
            return KtxErrorCode.InvalidValue;
        }

        return Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.transcodeBasis(ktxTranscodeFormat, ktxTranscodeFlags));
    }

    /** @inheritDoc */
    public convertCompact(compactParams: ConvertCompactParams): KtxErrorCode {
        const vkFormat = compactParams.vkFormat;

        if (!(vkFormat === VkFormat.R4G4B4A4_UNORM_PACK16
            || vkFormat === VkFormat.R5G6B5_UNORM_PACK16
            || vkFormat === VkFormat.R5G5B5A1_UNORM_PACK16)) {
            console.error(`convertCompact: unsupported VkFormat ${VkFormat[vkFormat] ?? vkFormat}`);
            return KtxErrorCode.InvalidValue;
        }

        if (this.needsTranscoding) {
            console.error("convertCompact: the texture holds Basis Universal data. Call transcodeBasis first.");
            return KtxErrorCode.InvalidOperation;
        }

        if (this.vkFormat !== VkFormat.R8G8B8A8_UNORM && this.vkFormat !== VkFormat.R8G8B8A8_SRGB) {
            console.error(`convertCompact: source format must be RGBA8, got ${VkFormat[this.vkFormat] ?? this.vkFormat}`);
            return KtxErrorCode.InvalidOperation;
        }

        let destTexture: RisKtx2Texture;
        try {
            destTexture = this.createNativeTexture(Mapper.mapVkFormat(vkFormat));
        } catch (error) {
            console.error(`convertCompact: ${errorMessage(error)}`);
            return KtxErrorCode.InvalidOperation;
        }

        try {
            const levels = Math.max(1, this.levelCount);
            const layers = this.arrayTexture ? Math.max(1, this.layerCount) : 1;
            const faces = this.cubemapTexture ? Math.max(1, this.faceCount) : Math.max(1, this.depth);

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
                        if (errorCode !== KtxErrorCode.Success) {
                            destTexture.delete?.();
                            return errorCode;
                        }
                    }
                }
            }

            this.copyKeyValuesTo(destTexture);

            const previous = this.ktxTexture;
            this.ktxTexture = destTexture;
            this.headerTypeSize = 2;
            this.scheme = KtxSupercompressionScheme.None;
            this.supercompressionData = new Uint8Array(0);
            previous.delete?.();
            return KtxErrorCode.Success;
        } catch (error) {
            destTexture.delete?.();
            console.error(`convertCompact: ${errorMessage(error)}`);
            return KtxErrorCode.InvalidOperation;
        }
    }

    /**
     * Creates an empty native texture with the same dimensions as this one
     * and `vkFormat`.
     */
    private createNativeTexture(vkFormat: number): RisKtx2Texture {
        const createInfo = new this.ktxLib.TextureCreateInfo();
        try {
            const is3d = this.depth > 1;
            createInfo.baseWidth = this.baseWidth;
            createInfo.baseHeight = this.baseHeight;
            createInfo.vkFormat = vkFormat;
            createInfo.baseDepth = is3d ? this.depth : 1;
            createInfo.numDimensions = is3d ? 3 : 2;
            createInfo.numLevels = Math.max(1, this.levelCount);
            createInfo.numLayers = this.arrayTexture ? Math.max(1, this.layerCount) : 1;
            createInfo.numFaces = this.cubemapTexture ? Math.max(1, this.faceCount) : 1;
            createInfo.isArray = this.arrayTexture;
            if (this.cubemapTexture) {
                createInfo.isCubemap = true;
            }
            createInfo.generateMipmaps = false;
            const created = this.ktxLib.Ktx2Texture.create(createInfo, this.ktxLib.TextureCreateStorage.AllocStorage);
            if (typeof created.isValid === "function" && !created.isValid()) {
                const error = Mapper.mapErrorCodeFromKtxLib(created.getLastError());
                created.delete?.();
                throw new Error(`Ktx2TextureImpl.create failed: ${KtxErrorCode[error] ?? error}`);
            }
            return created;
        } finally {
            createInfo.delete?.();
        }
    }

    /** Copies live KTX2 metadata from this texture onto `destTexture`. */
    private copyKeyValuesTo(destTexture: RisKtx2Texture): void {
        const bytes = this.writeToMemory();
        const keys = Object.keys(this.readKvData(bytes));
        for (const key of keys) {
            const value = this.findKeyValueBytes(key);
            if (value) {
                destTexture.addKVPair(key, value);
            }
        }
    }

    /** @inheritDoc */
    public createCopy(): Ktx2Texture {
        const copy = this.ktxTexture.createCopy();
        return new Ktx2TextureImpl(this.ktxLib, copy, this, this.filePath);
    }

    /** @inheritDoc */
    public setImageFromMemory(level: number, layer: number, faceSlice: number, imageData: ArrayBufferView): KtxErrorCode {
        const bytes = toUint8Array(imageData);
        return Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.setImageFromMemory(level, layer, faceSlice, bytes));
    }

    /** @inheritDoc */
    public writeToMemory(): ArrayBufferView {
        const bytes = this.ktxTexture.writeToMemory();
        if (!bytes) {
            throw new Error("writeToMemory: libktx could not serialize the texture.");
        }
        return bytes;
    }

    /** @inheritDoc */
    public deflateZlib(compressionLevel: number): KtxErrorCode {
        const errorCode = Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.deflateZlib(compressionLevel));
        if (errorCode === KtxErrorCode.Success) {
            this.scheme = KtxSupercompressionScheme.Zlib;
        }
        return errorCode;
    }

    /** @inheritDoc */
    public deflateZstd(compressionLevel: number): KtxErrorCode {
        const errorCode = Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.deflateZstd(compressionLevel));
        if (errorCode === KtxErrorCode.Success) {
            this.scheme = KtxSupercompressionScheme.Zstd;
        }
        return errorCode;
    }

    /** @inheritDoc */
    public glUpload(): KtxWebGLUploadResult {
        if (!Ktx2TextureImpl.glContext) {
            throw new Error("glUpload: no WebGL context. Pass preinitializedWebGLContext to Ktx2Factory.initializeAsync first.");
        }
        if (this.needsTranscoding) {
            throw new Error("glUpload: the texture holds Basis Universal data. Call transcodeBasis first.");
        }
        const {error, object, target, ktxError} = this.ktxTexture.glUpload();
        return {error, object: object ?? undefined, target, ktxError: Mapper.mapErrorCodeFromKtxLib(ktxError)};
    }

    /** @inheritDoc */
    public gpuUpload(params: GPUUploadParams = {}): KtxWebGPUUploadResult {
        if (!Ktx2TextureImpl.gpuDevice) {
            throw new Error("gpuUpload: no GPUDevice. Pass preinitializedGPUDevice to Ktx2Factory.initializeAsync first.");
        }
        if (this.needsTranscoding) {
            throw new Error("gpuUpload: the texture holds Basis Universal data. Call transcodeBasis first.");
        }
        const {error, object, target, ktxError} = this.ktxTexture.wgpuUpload(Ktx2TextureImpl.gpuDevice, params.textureUsage ?? 0);
        return {error, object: object ?? undefined, target, ktxError: Mapper.mapErrorCodeFromKtxLib(ktxError)};
    }

    /** @inheritDoc */
    public addKVPairString(key: string, value: string): KtxErrorCode {
        const errorCode = Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.addKVPairString(key, value));
        if (errorCode === KtxErrorCode.Success) {
            this.keyValueData[key] = value;
        }
        return errorCode;
    }

    /** @inheritDoc */
    public addKVPairByte(key: string, value: ArrayBufferView): KtxErrorCode {
        const bytes = toUint8Array(value);
        const errorCode = Mapper.mapErrorCodeFromKtxLib(this.ktxTexture.addKVPair(key, bytes));
        if (errorCode === KtxErrorCode.Success) {
            const end = bytes.length > 0 && bytes[bytes.length - 1] === 0 ? bytes.length - 1 : bytes.length;
            this.keyValueData[key] = new TextDecoder().decode(bytes.subarray(0, end));
        }
        return errorCode;
    }

    /** @inheritDoc */
    public deleteKVPair(key: string): void {
        this.ktxTexture.deleteKVPair(key);
        delete this.keyValueData[key];
    }

    /** @inheritDoc */
    public findKeyValue(key: string): string | undefined {
        // libktx returns a Uint8Array, or null when the key is missing.
        // String values are UTF-8 with a trailing NUL.
        const data = this.ktxTexture.findValue(key);
        if (!data) {
            return undefined;
        }
        const end = data[data.length - 1] === 0 ? data.length - 1 : data.length;
        return new TextDecoder().decode(data.subarray(0, end));
    }

    /** @inheritdoc */
    public findKeyValueBytes(key: string): Uint8Array | undefined {
        // libktx returns a view of the value in WebAssembly memory, or null.
        const data = this.ktxTexture.findValue(key);
        return data ? data.slice() : undefined;
    }

    /** @inheritDoc */
    public delete(): void {
        this.ktxTexture.delete();
    }
}

function toUint8Array(view: ArrayBufferView): Uint8Array {
    return view instanceof Uint8Array
        ? view
        : new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}


