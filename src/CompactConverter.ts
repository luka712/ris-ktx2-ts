import {VkFormat} from "./VkFormat";

/**
 * Converts uncompressed RGBA8 pixels to a compact packed format.
 * @internal
 */
export class CompactConverter {

    /**
     * Packs RGBA8 as `R4G4B4A4_UNORM_PACK16`.
     *
     * Each channel keeps its high 4 bits. The 16-bit word is
     * `R4 << 12 | G4 << 8 | B4 << 4 | A4`, stored little-endian.
     */
    private static _convertToRGBA4444(source: Uint8Array<ArrayBufferLike>): Uint8Array<ArrayBufferLike> {
        return CompactConverter._pack(source, (r, g, b, a) =>
            ((r >> 4) << 12) | ((g >> 4) << 8) | ((b >> 4) << 4) | (a >> 4));
    }

    /**
     * Packs RGBA8 as `R5G6B5_UNORM_PACK16`.
     *
     * Red and blue keep 5 bits, green keeps 6. Alpha is dropped. The 16-bit
     * word is `R5 << 11 | G6 << 5 | B5`, stored little-endian.
     */
    private static _convertToRGB565(source: Uint8Array<ArrayBufferLike>): Uint8Array<ArrayBufferLike> {
        return CompactConverter._pack(source, (r, g, b) =>
            ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3));
    }

    /**
     * Packs RGBA8 as `R5G5B5A1_UNORM_PACK16`.
     *
     * RGB keep 5 bits. Alpha is 1 when the source alpha is at least 128.
     * The 16-bit word is `R5 << 11 | G5 << 6 | B5 << 1 | A1`, stored little-endian.
     */
    private static _convertToRGB5A1(source: Uint8Array<ArrayBufferLike>): Uint8Array<ArrayBufferLike> {
        return CompactConverter._pack(source, (r, g, b, a) =>
            ((r >> 3) << 11) | ((g >> 3) << 6) | ((b >> 3) << 1) | (a >> 7));
    }

    private static _pack(
        source: Uint8Array<ArrayBufferLike>,
        pack: (r: number, g: number, b: number, a: number) => number,
    ): Uint8Array<ArrayBufferLike> {
        const destination = new Uint8Array(source.length / 2);
        for (let i = 0, j = 0; i < source.length; i += 4, j += 2) {
            const pixel = pack(source[i], source[i + 1], source[i + 2], source[i + 3]);
            destination[j] = pixel & 0xFF;
            destination[j + 1] = pixel >> 8;
        }
        return destination;
    }

    /**
     * Packs uncompressed RGBA8 pixels as `vkFormat`.
     *
     * `source` is tightly packed RGBA8, 4 bytes per pixel. The result is half
     * as long: one little-endian 16-bit word per pixel.
     *
     * Supported formats:
     * - {@link VkFormat.R4G4B4A4_UNORM_PACK16}: high 4 bits of each channel
     * - {@link VkFormat.R5G6B5_UNORM_PACK16}: 5-bit red and blue, 6-bit green, alpha dropped
     * - {@link VkFormat.R5G5B5A1_UNORM_PACK16}: 5-bit RGB, 1-bit alpha (set when source alpha is at least 128)
     *
     * @param source - RGBA8 pixel bytes.
     * @param vkFormat - Compact packed format to convert to.
     * @returns Packed pixels as little-endian 16-bit words.
     * @throws {Error} When `vkFormat` is not one of the supported compact formats.
     */
    public static convert(source: Uint8Array<ArrayBufferLike>, vkFormat: VkFormat): Uint8Array<ArrayBufferLike> {
        if (vkFormat == VkFormat.R4G4B4A4_UNORM_PACK16) {
            return CompactConverter._convertToRGBA4444(source);
        }
        if (vkFormat == VkFormat.R5G6B5_UNORM_PACK16) {
            return CompactConverter._convertToRGB565(source);
        }
        if (vkFormat == VkFormat.R5G5B5A1_UNORM_PACK16) {
            return CompactConverter._convertToRGB5A1(source);
        }

        throw new Error("Unsupported format");
    }
}
