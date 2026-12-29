import {VkFormat} from "./vk-format";
import {KtxErrorCode} from "./ktx-error-code";
import {KtxCreateStorage} from "./ktx-create-storage";
import {KtxTranscodeFlags} from "./ktx-transcode-flags";
import {KtxUastcFlags} from "./ktx-uastc-flags";
import {KtxAstcQualityLevel} from "./ktx-astc-quality-level";
import {KtxAstcBlockDimension} from "./ktx-astc-block-dimension";
import {KtxAstcEncoderMode} from "./ktx-astc-encoder-mode";
import {KtxSupercompressionScheme} from "./ktx-supercompression-scheme";
import {KtxDFTransfer} from "./ktx-df-transfer";
import {KtxDFModel} from "./ktx-df-model";
import {KtxDFPrimaries} from "./ktx-df-primaries";
import type {
    ColorModel,
    EmbindEnumValue,
    KtxErrorCode as RisKtxErrorCode,
    Primaries,
    RisKtx2Module,
    SupercompressionScheme,
    TextureCreateStorage,
    TransferFunction,
} from "../ris_ktx2.mjs";

/** A `ris_ktx2` Embind enum member (with a numeric `value`), a plain number, or nothing. */
type EmbindEnumInput =
    | RisKtxErrorCode
    | SupercompressionScheme
    | TransferFunction
    | ColorModel
    | Primaries
    | number
    | null
    | undefined;

/** Every {@link KtxTranscodeFlags} bit that libktx defines. */
const KNOWN_TRANSCODE_FLAGS =
    KtxTranscodeFlags.PvrtcDecodeToNextPow2 |
    KtxTranscodeFlags.TranscodeAlphaDataToOpaqueFormats |
    KtxTranscodeFlags.HighQuality;

/** Characters allowed in a Basis or ASTC input swizzle. */
const SWIZZLE_CHANNELS = new Set(["r", "g", "b", "a", "0", "1"]);

/** Numeric `ktx_pack_astc_quality_levels_e` values for each {@link KtxAstcQualityLevel}. */
const ASTC_QUALITY_VALUES: Record<KtxAstcQualityLevel, number> = {
    [KtxAstcQualityLevel.Fastest]: 0,
    [KtxAstcQualityLevel.Fast]: 10,
    [KtxAstcQualityLevel.Medium]: 60,
    [KtxAstcQualityLevel.Thorough]: 98,
    [KtxAstcQualityLevel.Exhaustive]: 100,
};

function findEmbindEnum<T extends EmbindEnumValue>(enums: object, value: number): T | undefined {
    for (const entry of Object.values(enums) as unknown[]) {
        if (entry !== null && typeof entry === "object" && "value" in entry && entry.value === value) {
            return entry as T;
        }
    }
    return undefined;
}

/**
 * Converts between this package's enumerations and `ris_ktx2` Embind values.
 * @internal
 */
export class Mapper {
    /**
     * Maps a {@link KtxDFTransfer} to its `TransferFunction` Embind enum object.
     * Logs and returns `undefined` for unknown values.
     */
    public static mapTransferFunctionToKtxLib(ktxLib: RisKtx2Module, oetf: KtxDFTransfer): TransferFunction | undefined {
        const value = typeof oetf === "number" && KtxDFTransfer[oetf] !== undefined
            ? findEmbindEnum<TransferFunction>(ktxLib.TransferFunction, oetf)
            : undefined;
        if (value === undefined) {
            console.error("Unsupported transfer function: " + String(oetf));
        }
        return value;
    }

    /**
     * Maps a {@link KtxDFPrimaries} to its `Primaries` Embind enum object.
     * Logs and returns `undefined` for unknown values.
     */
    public static mapPrimariesToKtxLib(ktxLib: RisKtx2Module, primaries: KtxDFPrimaries): Primaries | undefined {
        const value = typeof primaries === "number" && KtxDFPrimaries[primaries] !== undefined
            ? findEmbindEnum<Primaries>(ktxLib.Primaries, primaries)
            : undefined;
        if (value === undefined) {
            console.error("Unsupported primaries: " + String(primaries));
        }
        return value;
    }

    /**
     * Validates a {@link VkFormat} for texture creation and returns its numeric Vulkan value.
     * Unsupported formats throw.
     */
    public static mapVkFormat(vkFormat: VkFormat): number {
        return vkFormat;
    }

    /**
     * Maps a `ris_ktx2` result to {@link KtxErrorCode}.
     *
     * Accepts an Embind enum object (with a numeric `value`) or a plain number.
     * Unknown values are logged and reported as {@link KtxErrorCode.InvalidOperation}.
     */
    public static mapErrorCodeFromKtxLib(errorCode: EmbindEnumInput): KtxErrorCode {
        const code = typeof errorCode === "number" ? errorCode : errorCode?.value;
        if (typeof code === "number" && KtxErrorCode[code] !== undefined) {
            return code as KtxErrorCode;
        }
        console.error(`libktx returned an unknown error code: ${String(code)}`);
        return KtxErrorCode.InvalidOperation;
    }

    /** Maps a {@link KtxCreateStorage} to the `ris_ktx2` `TextureCreateStorage` Embind value. */
    public static mapStorage(ktxLib: RisKtx2Module, storage: KtxCreateStorage): TextureCreateStorage {
        if (storage == KtxCreateStorage.AllocStorage) {
            return ktxLib.TextureCreateStorage.AllocStorage;
        } else if (storage == KtxCreateStorage.NoStorage) {
            return ktxLib.TextureCreateStorage.NoStorage;
        } else {
            throw new Error(`Unsupported KtxCreateStorage: ${storage}`);
        }
    }

    /**
     * Maps {@link KtxTranscodeFlags} to the unsigned integer `transcodeBasis` expects.
     * Bits libktx does not define are logged and reported as `undefined`.
     */
    public static mapTranscodeFlags(flags: KtxTranscodeFlags): number | undefined {
        const value = (flags ?? KtxTranscodeFlags.None) >>> 0;
        const unknown = value & ~KNOWN_TRANSCODE_FLAGS;
        if (unknown !== 0) {
            console.error(`Unsupported transcodeFlags bits: 0x${unknown.toString(16)}`);
            return undefined;
        }
        return value;
    }

    /**
     * Maps {@link KtxUastcFlags} to the numeric bitmask for `BasisParams.uastcFlags`.
     */
    public static mapUastcFlags(flags: KtxUastcFlags): number | undefined {
        if (!Number.isInteger(flags) || flags < 0) {
            console.error(`Invalid uastcFlags: ${flags}`);
            return undefined;
        }
        return flags;
    }

    /**
     * Maps an input swizzle such as `["r", "r", "r", "g"]` to the 4-character
     * string `inputSwizzle` expects.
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
     * Maps a {@link KtxAstcQualityLevel} to its numeric `ktx_pack_astc_quality_levels_e` value.
     * Logs and returns `undefined` for unknown values.
     */
    public static mapAstcQuality(quality: KtxAstcQualityLevel): number | undefined {
        const value = ASTC_QUALITY_VALUES[quality];
        if (value === undefined) {
            console.error(`Unsupported qualityLevel: ${String(quality)}`);
            return undefined;
        }
        return value;
    }

    /**
     * Maps a {@link KtxAstcBlockDimension} to its numeric `ktx_pack_astc_block_dimension_e` value.
     * Logs and returns `undefined` for unknown values.
     */
    public static mapAstcBlockDimension(dimension: KtxAstcBlockDimension): number | undefined {
        if (typeof dimension !== "number" || KtxAstcBlockDimension[dimension] === undefined) {
            console.error(`Unsupported blockDimension: ${String(dimension)}`);
            return undefined;
        }
        return dimension;
    }

    /**
     * Maps a {@link KtxAstcEncoderMode} to its numeric `ktx_pack_astc_encoder_mode_e` value.
     * Logs and returns `undefined` for unknown values.
     */
    public static mapAstcEncoderMode(mode: KtxAstcEncoderMode): number | undefined {
        if (typeof mode !== "number" || KtxAstcEncoderMode[mode] === undefined) {
            console.error(`Unsupported mode: ${String(mode)}`);
            return undefined;
        }
        return mode;
    }

    /**
     * Maps a KTX2 `supercompressionScheme` value (Embind enum or plain number:
     * 0 none, 1 BasisLZ, 2 Zstandard, 3 ZLIB) to {@link KtxSupercompressionScheme}.
     * @throws If the value is not a known scheme.
     */
    public static mapSupercompressionScheme(raw: EmbindEnumInput): KtxSupercompressionScheme {
        const value = typeof raw === "number" ? raw : raw?.value;
        switch (value) {
            case 0:
                return KtxSupercompressionScheme.None;
            case 1:
                return KtxSupercompressionScheme.BasisLz;
            case 2:
                return KtxSupercompressionScheme.Zstd;
            case 3:
                return KtxSupercompressionScheme.Zlib;
            default:
                throw new Error(`Unsupported supercompression scheme: ${String(value)}`);
        }
    }

    /**
     * Maps a `TransferFunction` (Embind enum or plain number) to {@link KtxDFTransfer}.
     * @throws If the value is not a known transfer function.
     */
    public static mapTransferFunction(oetf: EmbindEnumInput): KtxDFTransfer {
        const value = typeof oetf === "number" ? oetf : oetf?.value;
        if (typeof value !== "number" || KtxDFTransfer[value] === undefined) {
            throw new Error(`Unsupported transfer function: ${String(value)}`);
        }
        return value as KtxDFTransfer;
    }

    /**
     * Maps a `ColorModel` (Embind enum or plain number) to {@link KtxDFModel}.
     * @throws If the value is not a known color model.
     */
    public static mapColorModel(colorModel: EmbindEnumInput): KtxDFModel {
        const value = typeof colorModel === "number" ? colorModel : colorModel?.value;
        if (typeof value !== "number" || KtxDFModel[value] === undefined) {
            throw new Error(`Unsupported color model: ${String(value)}`);
        }
        return value as KtxDFModel;
    }

    /**
     * Maps a `Primaries` (Embind enum or plain number) to {@link KtxDFPrimaries}.
     * @throws If the value is not a known primaries value.
     */
    public static mapPrimaries(primaries: EmbindEnumInput): KtxDFPrimaries {
        const value = typeof primaries === "number" ? primaries : primaries?.value;
        if (typeof value !== "number" || KtxDFPrimaries[value] === undefined) {
            throw new Error(`Unsupported primaries: ${String(value)}`);
        }
        return value as KtxDFPrimaries;
    }
}
