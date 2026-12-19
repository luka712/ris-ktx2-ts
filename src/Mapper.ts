import {VkFormat} from "./VkFormat";
import {KtxErrorCode} from "./KtxErrorCode";
import {KtxCreateStorage} from "./KtxCreateStorage";
import {KtxTranscodeFlags} from "./KtxTranscodeFlags";
import {KtxUastcFlags} from "./KtxUastcFlags";
import {KtxAstcQualityLevel} from "./KtxAstcQualityLevel";
import {KtxAstcBlockDimension} from "./KtxAstcBlockDimension";
import {KtxAstcEncoderMode} from "./KtxAstcEncoderMode";
import {KtxSupercompressionScheme} from "./KtxSupercompressionScheme";
import {KtxDFTransfer} from "./KtxDFTransfer";

/** Every {@link KtxTranscodeFlags} bit that libktx defines. */
const KNOWN_TRANSCODE_FLAGS =
    KtxTranscodeFlags.PVRTC_DECODE_TO_NEXT_POW2 |
    KtxTranscodeFlags.TRANSCODE_ALPHA_DATA_TO_OPAQUE_FORMATS |
    KtxTranscodeFlags.HIGH_QUALITY;

/** Characters allowed in a Basis or ASTC input swizzle. */
const SWIZZLE_CHANNELS = new Set(["r", "g", "b", "a", "0", "1"]);

/**
 * Converts between this package's enumerations and libktx Embind values.
 * @internal
 */
export class Mapper {

    /**
     * Maps a {@link VkFormat} to the libktx value. Only `R8G8B8A8_UNORM` and
     * `R8G8B8A8_SRGB` are supported; other formats throw.
     */
    public static mapVkFormat(ktxLib: any, vkFormat: VkFormat) {
        if (vkFormat === VkFormat.R8G8B8A8_UNORM) {
            return ktxLib.VkFormat.R8G8B8A8_UNORM;
        } else if (vkFormat === VkFormat.R8G8B8A8_SRGB) {
            return ktxLib.VkFormat.R8G8B8A8_SRGB;
        } else if (vkFormat === VkFormat.R5G6B5_UNORM_PACK16) {
            return ktxLib.VkFormat.R5G6B5_UNORM_PACK16;
        } else if (vkFormat === VkFormat.R5G5B5A1_UNORM_PACK16) {
            return ktxLib.VkFormat.R5G5B5A1_UNORM_PACK16;
        } else if (vkFormat == VkFormat.R4G4B4A4_UNORM_PACK16) {
            return ktxLib.VkFormat.R4G4B4A4_UNORM_PACK16;
        } else {
            throw new Error(`Unsupported VkFormat: ${VkFormat[vkFormat] ?? vkFormat}`);
        }
    }

    /**
     * Maps a libktx result to {@link KtxErrorCode}.
     *
     * libktx returns an Embind enum value (an object with a numeric `value`).
     * Plain numbers are accepted too. The numeric values match
     * `ktx_error_code_e`, so every known code maps to the member with the same
     * value. Unknown values are logged and reported as
     * {@link KtxErrorCode.INVALID_OPERATION}.
     */
    public static mapErrorCodeFromKtxLib(errorCode: any): KtxErrorCode {
        const code = typeof errorCode === "number" ? errorCode : errorCode?.value;
        if (typeof code === "number" && KtxErrorCode[code] !== undefined) {
            return code as KtxErrorCode;
        }
        console.error(`libktx returned an unknown error code: ${String(code)}`);
        return KtxErrorCode.INVALID_OPERATION;
    }

    /** Maps a {@link KtxCreateStorage} to the libktx value. */
    public static mapStorage(ktxLib: any, storage: KtxCreateStorage) {
        if (storage == KtxCreateStorage.ALLOC_STORAGE) {
            return ktxLib.TextureCreateStorageEnum.ALLOC_STORAGE
        } else if (storage == KtxCreateStorage.NO_STORAGE) {
            return ktxLib.TextureCreateStorageEnum.NO_STORAGE;
        } else {
            throw new Error(`Unsupported KtxCreateStorage: ${storage}`);
        }
    }

    /**
     * Maps {@link KtxTranscodeFlags} to the value libktx `transcodeBasis` expects.
     *
     * The binding reads the flags as a plain unsigned integer. Passing its
     * `TranscodeFlags` Embind enum object is read as `0`, so a number is passed.
     * Bits libktx does not define are logged and reported as `undefined`.
     */
    public static mapTranscodeFlags(flags: KtxTranscodeFlags): number | undefined {
        const value = (flags ?? KtxTranscodeFlags.NONE) >>> 0;
        const unknown = value & ~KNOWN_TRANSCODE_FLAGS;
        if (unknown !== 0) {
            console.error(`Unsupported transcodeFlags bits: 0x${unknown.toString(16)}`);
            return undefined;
        }
        return value;
    }

    /**
     * Maps {@link KtxUastcFlags} to the value of the libktx `basisParams.uastcFlags` field.
     *
     * The field is an Embind enum (`pack_uastc_flag_bits`). It only has named
     * members for the five levels, and Embind writes an enum by reading its
     * `value` property. A named member is used when one matches. A
     * combination of a level and hints is passed as `{ value }`.
     */
    public static mapUastcFlags(ktxLib: any, flags: KtxUastcFlags): any {
        if (!Number.isInteger(flags) || flags < 0) {
            console.error(`Invalid uastcFlags: ${flags}`);
            return undefined;
        }
        const members = ktxLib.pack_uastc_flag_bits;
        if (members) {
            for (const key of Object.keys(members)) {
                const member = members[key];
                if (member && typeof member === "object" && member.value === flags) {
                    return member;
                }
            }
        }
        return {value: flags};
    }

    /**
     * Maps an input swizzle such as `["r", "r", "r", "g"]` to the 4-character
     * string the libktx `basisParams.inputSwizzle` field expects.
     * Logs and returns `undefined` unless there are exactly four entries from
     * `r`, `g`, `b`, `a`, `0`, `1`.
     */
    public static mapInputSwizzle(swizzle: string[]): string | undefined {
        if (!Array.isArray(swizzle) || swizzle.length !== 4 || !swizzle.every(c => SWIZZLE_CHANNELS.has(c))) {
            console.error(
                `Invalid inputSwizzle ${JSON.stringify(swizzle)}: expected four entries, each one of "r", "g", "b", "a", "0", "1".`,
            );
            return undefined;
        }
        return swizzle.join("");
    }

    /**
     * Maps an {@link KtxAstcQualityLevel} to the libktx
     * `pack_astc_quality_levels` Embind enum member of the same name.
     * Logs and returns `undefined` for unknown values.
     */
    public static mapAstcQuality(ktxLib: any, quality: KtxAstcQualityLevel): any {
        return Mapper.mapEmbindEnumByName(ktxLib.pack_astc_quality_levels, KtxAstcQualityLevel, quality, "qualityLevel");
    }

    /**
     * Maps a {@link KtxAstcBlockDimension} to the libktx
     * `pack_astc_block_dimension` Embind enum member of the same name.
     * Logs and returns `undefined` for unknown values.
     */
    public static mapAstcBlockDimension(ktxLib: any, dimension: KtxAstcBlockDimension): any {
        return Mapper.mapEmbindEnumByName(ktxLib.pack_astc_block_dimension, KtxAstcBlockDimension, dimension, "blockDimension");
    }

    /**
     * Maps a {@link KtxAstcEncoderMode} to the libktx
     * `pack_astc_encoder_mode` Embind enum member of the same name.
     * Logs and returns `undefined` for unknown values.
     */
    public static mapAstcEncoderMode(ktxLib: any, mode: KtxAstcEncoderMode): any {
        return Mapper.mapEmbindEnumByName(ktxLib.pack_astc_encoder_mode, KtxAstcEncoderMode, mode, "mode");
    }

    /**
     * Looks up the Embind enum member whose name matches the TS enum key.
     * Embind enum fields silently read a plain number as `0`, so the member
     * object must be passed.
     */
    private static mapEmbindEnumByName(members: any, tsEnum: Record<string, string | number>, value: string | number, field: string): any {
        const key = typeof value === "number" ? tsEnum[value] : (Object.values(tsEnum).includes(value) ? value : undefined);
        const member = typeof key === "string" && members ? members[key] : undefined;
        if (member === undefined) {
            console.error(`Unsupported ${field}: ${String(value)}`);
            return undefined;
        }
        return member;
    }

    /**
     * Maps the raw KTX2 `supercompressionScheme` header value
     * (0 none, 1 BasisLZ, 2 Zstandard, 3 ZLIB) to {@link KtxSupercompressionScheme}.
     * @param value - The raw header value.
     * @throws If the value is not a known scheme.
     */
    public static mapSupercompressionScheme(value: number): KtxSupercompressionScheme {
        switch (value) {
            case 0:
                return KtxSupercompressionScheme.NONE;
            case 1:
                return KtxSupercompressionScheme.BASIS_LZ;
            case 2:
                return KtxSupercompressionScheme.ZSTD;
            case 3:
                return KtxSupercompressionScheme.ZLIB;
            default:
                throw new Error(`Unsupported supercompression scheme: ${value}`);
        }
    }

    /**
     * Maps libktx's `oetf` (an Embind `khr_df_transfer` member, or a plain
     * number) to {@link KtxDFTransfer}.
     * @param oetf - The value read from the libktx texture.
     * @throws If the value is not a known transfer function.
     */
    public static mapTransferFunction(oetf: any): KtxDFTransfer {
        const value = typeof oetf === "number" ? oetf : oetf?.value;
        if (typeof value !== "number" || KtxDFTransfer[value] === undefined) {
            throw new Error(`Unsupported transfer function: ${String(value)}`);
        }
        return value as KtxDFTransfer;
    }
}
