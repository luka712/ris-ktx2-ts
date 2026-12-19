import { describe, expect, it } from "vitest";
import {
    KtxCreateStorage,
    KtxErrorCode,
    KtxTranscodeFlags,
    KtxTranscodeFormat,
    KtxUastcFlags,
    TextureFormatInfo,
    VkFormat,
    type IKtx2Factory,
    type IKtxTextureCreateInfo,
} from "../src";

describe("TextureFormatInfo", () => {
    it("sizes an uncompressed RGBA8 level", () => {
        const info = TextureFormatInfo.rgba8();

        expect(info.blockWidth).toBe(1);
        expect(info.blockHeight).toBe(1);
        expect(info.blockDepth).toBe(1);
        expect(info.bytesPerBlock).toBe(4);
        expect(info.pixelSize).toBe(4);
        expect(info.getBlocksPerRow(2)).toBe(2);
        expect(info.getBlocksPerColumn(2)).toBe(2);
        expect(info.getBlocksPerSlice(2)).toBe(2);
        expect(info.getBytesPerRow(2)).toBe(8);
        expect(info.getDataSize(2, 2)).toBe(16);
        expect(info.getDataSize3D(2, 2, 2)).toBe(32);
        expect(info.getAlignedBytesPerRow(1)).toBe(256);
        expect(info.getAlignedBytesPerRow(64)).toBe(256);
        expect(info.getAlignedBytesPerRow(65)).toBe(512);
    });

    it.each([
        ["r8", TextureFormatInfo.r8(), 1],
        ["rg8", TextureFormatInfo.rg8(), 2],
        ["rgb8", TextureFormatInfo.rgb8(), 3],
        ["rgba8", TextureFormatInfo.rgba8(), 4],
        ["rgba4444", TextureFormatInfo.rgba4444(), 4],
        ["rgb565", TextureFormatInfo.rgb565(), 3],
        ["rgb5a1", TextureFormatInfo.rgb5a1(), 4],
        ["bc1Rgb", TextureFormatInfo.bc1Rgb(), 3],
        ["bc1Rgba", TextureFormatInfo.bc1Rgba(), 4],
        ["bc4", TextureFormatInfo.bc4(), 1],
        ["bc5", TextureFormatInfo.bc5(), 2],
        ["bc7", TextureFormatInfo.bc7(), 4],
        ["etc1", TextureFormatInfo.etc1(), 3],
        ["etc2Rgb", TextureFormatInfo.etc2Rgb(), 3],
        ["eacR11", TextureFormatInfo.eacR11(), 1],
        ["eacRg11", TextureFormatInfo.eacRg11(), 2],
        ["astc4x4Rgba", TextureFormatInfo.astc4x4Rgba(), 4],
        ["pvrtc1Rgb4Bpp", TextureFormatInfo.pvrtc1Rgb4Bpp(), 3],
        ["depth24Stencil8", TextureFormatInfo.depth24Stencil8(), 2],
        ["depth32Float", TextureFormatInfo.depth32Float(), 1],
    ])("reports %s channels", (_name, info, channels) => {
        expect(info.channels).toBe(channels);
    });

    it("rounds compressed blocks up to whole blocks", () => {
        const info = TextureFormatInfo.bc7();

        expect(info.pixelSize).toBe(1);
        expect(info.getBlocksPerRow(5)).toBe(2);
        expect(info.getBlocksPerColumn(5)).toBe(2);
        expect(info.getBlocksPerSlice(1)).toBe(1);
        expect(info.getBytesPerRow(5)).toBe(32);
        expect(info.getDataSize(1, 1)).toBe(16);
        expect(info.getDataSize(5, 5)).toBe(64);
        expect(info.getDataSize(256, 256)).toBe(65536);
        expect(info.getDataSize3D(4, 4, 2)).toBe(32);
        expect(info.getAlignedBytesPerRow(4)).toBe(256);
        expect(info.getAlignedBytesPerRow(64)).toBe(256);
        expect(info.getAlignedBytesPerRow(68)).toBe(512);
    });

    it("uses the same byte size for BC3, ETC2 RGBA, and ASTC 4x4", () => {
        const bc7 = TextureFormatInfo.bc7();

        expect(TextureFormatInfo.bc3()).toEqual(bc7);
        expect(TextureFormatInfo.etc2Rgba()).toEqual(bc7);
        expect(TextureFormatInfo.astc4x4Rgba()).toEqual(bc7);
        expect(TextureFormatInfo.depth24Stencil8()).toEqual(new TextureFormatInfo(1, 1, 1, 4, 2));
        expect(TextureFormatInfo.depth32Float()).toEqual(new TextureFormatInfo(1, 1, 1, 4, 1));
    });

    it("maps Vulkan formats that share an existing layout", () => {
        const rgba = TextureFormatInfo.rgba8();
        const rgbaFormats = [
            VkFormat.R8G8B8A8_UNORM,
            VkFormat.R8G8B8A8_SNORM,
            VkFormat.R8G8B8A8_USCALED,
            VkFormat.R8G8B8A8_SSCALED,
            VkFormat.R8G8B8A8_UINT,
            VkFormat.R8G8B8A8_SINT,
            VkFormat.R8G8B8A8_SRGB,
            VkFormat.B8G8R8A8_UNORM,
            VkFormat.B8G8R8A8_SNORM,
            VkFormat.B8G8R8A8_USCALED,
            VkFormat.B8G8R8A8_SSCALED,
            VkFormat.B8G8R8A8_UINT,
            VkFormat.B8G8R8A8_SINT,
            VkFormat.B8G8R8A8_SRGB,
            VkFormat.A8B8G8R8_UNORM_PACK32,
            VkFormat.A8B8G8R8_SNORM_PACK32,
            VkFormat.A8B8G8R8_USCALED_PACK32,
            VkFormat.A8B8G8R8_SSCALED_PACK32,
            VkFormat.A8B8G8R8_UINT_PACK32,
            VkFormat.A8B8G8R8_SINT_PACK32,
            VkFormat.A8B8G8R8_SRGB_PACK32,
        ];

        for (const format of rgbaFormats) {
            expect(TextureFormatInfo.fromVkFormat(format)).toEqual(rgba);
        }

        expect(TextureFormatInfo.fromVkFormat(VkFormat.D24_UNORM_S8_UINT)).toEqual(TextureFormatInfo.depth24Stencil8());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.D32_SFLOAT)).toEqual(TextureFormatInfo.depth32Float());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.ASTC_4X4_UNORM_BLOCK)).toEqual(TextureFormatInfo.astc4x4Rgba());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.ASTC_4X4_SRGB_BLOCK)).toEqual(TextureFormatInfo.astc4x4Rgba());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.ASTC_4X4_SFLOAT_BLOCK)).toEqual(TextureFormatInfo.astc4x4Rgba());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.ASTC_4X4_SFLOAT_BLOCK_EXT)).toEqual(TextureFormatInfo.astc4x4Rgba());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC3_UNORM_BLOCK)).toEqual(TextureFormatInfo.bc3());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC3_SRGB_BLOCK)).toEqual(TextureFormatInfo.bc3());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC7_UNORM_BLOCK)).toEqual(TextureFormatInfo.bc7());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC7_SRGB_BLOCK)).toEqual(TextureFormatInfo.bc7());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.ETC2_R8G8B8A8_UNORM_BLOCK)).toEqual(TextureFormatInfo.etc2Rgba());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.ETC2_R8G8B8A8_SRGB_BLOCK)).toEqual(TextureFormatInfo.etc2Rgba());
        for (const format of [VkFormat.BC1_RGB_UNORM_BLOCK, VkFormat.BC1_RGB_SRGB_BLOCK]) {
            expect(TextureFormatInfo.fromVkFormat(format)).toEqual(TextureFormatInfo.bc1Rgb());
        }
        for (const format of [VkFormat.BC1_RGBA_UNORM_BLOCK, VkFormat.BC1_RGBA_SRGB_BLOCK]) {
            expect(TextureFormatInfo.fromVkFormat(format)).toEqual(TextureFormatInfo.bc1Rgba());
        }
        for (const format of [VkFormat.R8G8B8_UNORM, VkFormat.R8G8B8_SRGB, VkFormat.R8G8B8_UINT, VkFormat.B8G8R8_UNORM, VkFormat.B8G8R8_SRGB]) {
            expect(TextureFormatInfo.fromVkFormat(format)).toEqual(TextureFormatInfo.rgb8());
        }
        expect(TextureFormatInfo.rgb8()).toMatchObject({ blockWidth: 1, blockHeight: 1, blockDepth: 1, bytesPerBlock: 3 });
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC2_UNORM_BLOCK)).toEqual(TextureFormatInfo.bc2());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC2_SRGB_BLOCK)).toEqual(TextureFormatInfo.bc2());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC4_UNORM_BLOCK)).toEqual(TextureFormatInfo.bc4());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC4_SNORM_BLOCK)).toEqual(TextureFormatInfo.bc4());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC5_UNORM_BLOCK)).toEqual(TextureFormatInfo.bc5());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC5_SNORM_BLOCK)).toEqual(TextureFormatInfo.bc5());
        expect(TextureFormatInfo.bc4()).toMatchObject({ blockWidth: 4, blockHeight: 4, blockDepth: 1, bytesPerBlock: 8 });
        expect(TextureFormatInfo.bc5()).toMatchObject({ blockWidth: 4, blockHeight: 4, blockDepth: 1, bytesPerBlock: 16 });
        for (const format of [VkFormat.R8_UNORM, VkFormat.R8_SNORM, VkFormat.R8_USCALED, VkFormat.R8_SSCALED, VkFormat.R8_UINT, VkFormat.R8_SINT, VkFormat.R8_SRGB]) {
            expect(TextureFormatInfo.fromVkFormat(format)).toEqual(TextureFormatInfo.r8());
        }
        for (const format of [VkFormat.R8G8_UNORM, VkFormat.R8G8_SNORM, VkFormat.R8G8_USCALED, VkFormat.R8G8_SSCALED, VkFormat.R8G8_UINT, VkFormat.R8G8_SINT, VkFormat.R8G8_SRGB]) {
            expect(TextureFormatInfo.fromVkFormat(format)).toEqual(TextureFormatInfo.rg8());
        }
        expect(TextureFormatInfo.r8()).toMatchObject({ blockWidth: 1, blockHeight: 1, blockDepth: 1, bytesPerBlock: 1 });
        expect(TextureFormatInfo.rg8()).toMatchObject({ blockWidth: 1, blockHeight: 1, blockDepth: 1, bytesPerBlock: 2 });
        expect(TextureFormatInfo.fromVkFormat(VkFormat.R4G4B4A4_UNORM_PACK16)).toEqual(TextureFormatInfo.rgba4444());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.B4G4R4A4_UNORM_PACK16)).toEqual(TextureFormatInfo.rgba4444());
        expect(TextureFormatInfo.rgba4444()).toMatchObject({ blockWidth: 1, blockHeight: 1, blockDepth: 1, bytesPerBlock: 2, pixelSize: 2 });
        expect(TextureFormatInfo.fromVkFormat(VkFormat.R5G6B5_UNORM_PACK16)).toEqual(TextureFormatInfo.rgb565());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.B5G6R5_UNORM_PACK16)).toEqual(TextureFormatInfo.rgb565());
        expect(TextureFormatInfo.rgb565()).toMatchObject({ blockWidth: 1, blockHeight: 1, blockDepth: 1, bytesPerBlock: 2, channels: 3 });
        expect(TextureFormatInfo.fromVkFormat(VkFormat.R5G5B5A1_UNORM_PACK16)).toEqual(TextureFormatInfo.rgb5a1());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.B5G5R5A1_UNORM_PACK16)).toEqual(TextureFormatInfo.rgb5a1());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.A1R5G5B5_UNORM_PACK16)).toEqual(TextureFormatInfo.rgb5a1());
        expect(TextureFormatInfo.rgb5a1()).toMatchObject({ blockWidth: 1, blockHeight: 1, blockDepth: 1, bytesPerBlock: 2, channels: 4 });
        expect(TextureFormatInfo.fromVkFormat(VkFormat.EAC_R11_UNORM_BLOCK)).toEqual(TextureFormatInfo.eacR11());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.EAC_R11_SNORM_BLOCK)).toEqual(TextureFormatInfo.eacR11());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.EAC_R11G11_UNORM_BLOCK)).toEqual(TextureFormatInfo.eacRg11());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.EAC_R11G11_SNORM_BLOCK)).toEqual(TextureFormatInfo.eacRg11());
        expect(TextureFormatInfo.eacR11()).toMatchObject({ blockWidth: 4, blockHeight: 4, blockDepth: 1, bytesPerBlock: 8 });
        expect(TextureFormatInfo.eacRg11()).toMatchObject({ blockWidth: 4, blockHeight: 4, blockDepth: 1, bytesPerBlock: 16 });
        expect(TextureFormatInfo.fromVkFormat(VkFormat.ETC2_R8G8B8_UNORM_BLOCK)).toEqual(TextureFormatInfo.etc2Rgb());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.ETC2_R8G8B8_SRGB_BLOCK)).toEqual(TextureFormatInfo.etc2Rgb());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.ETC2_R8G8B8A1_UNORM_BLOCK)).toEqual(TextureFormatInfo.etc2Rgba1());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.ETC2_R8G8B8A1_SRGB_BLOCK)).toEqual(TextureFormatInfo.etc2Rgba1());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.PVRTC1_2BPP_UNORM_BLOCK_IMG)).toEqual(TextureFormatInfo.pvrtc1Rgba2Bpp());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.PVRTC1_4BPP_SRGB_BLOCK_IMG)).toEqual(TextureFormatInfo.pvrtc1Rgba4Bpp());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.PVRTC2_2BPP_UNORM_BLOCK_IMG)).toEqual(TextureFormatInfo.pvrtc2Rgba2Bpp());
        expect(TextureFormatInfo.fromVkFormat(VkFormat.PVRTC2_4BPP_SRGB_BLOCK_IMG)).toEqual(TextureFormatInfo.pvrtc2Rgba4Bpp());
        expect(TextureFormatInfo.pvrtc2Rgba2Bpp()).toMatchObject({ blockWidth: 8, blockHeight: 4, blockDepth: 1, bytesPerBlock: 8 });
    });

    it("sizes every 2D ASTC format with its block size", () => {
        const sizes = [[4, 4], [5, 4], [5, 5], [6, 5], [6, 6], [8, 5], [8, 6],
            [8, 8], [10, 5], [10, 6], [10, 8], [10, 10], [12, 10], [12, 12]];
        sizes.forEach(([w, h], i) => {
            for (const format of [VkFormat.ASTC_4X4_UNORM_BLOCK + 2 * i, VkFormat.ASTC_4X4_SRGB_BLOCK + 2 * i, VkFormat.ASTC_4X4_SFLOAT_BLOCK + i]) {
                const info = TextureFormatInfo.fromVkFormat(format);
                expect([info.blockWidth, info.blockHeight, info.blockDepth, info.bytesPerBlock]).toEqual([w, h, 1, 16]);
            }
        });
        expect(VkFormat[VkFormat.ASTC_4X4_UNORM_BLOCK + 26]).toBe("ASTC_12X12_UNORM_BLOCK");
    });

    it("throws for a Vulkan format with no layout", () => {
        expect(() => TextureFormatInfo.fromVkFormat(VkFormat.R16_UNORM)).toThrow(/no layout/);
        expect(() => TextureFormatInfo.fromVkFormat(VkFormat.BC6H_UFLOAT_BLOCK)).toThrow(/no layout/);
        expect(() => TextureFormatInfo.fromVkFormat(VkFormat.UNDEFINED)).toThrow(/VkFormat 0/);
    });
});

describe("public enumerations", () => {
    it("keeps the libktx and Vulkan numeric values", () => {
        expect(KtxErrorCode.SUCCESS).toBe(0);
        expect(KtxErrorCode.INVALID_OPERATION).toBe(10);
        expect(KtxErrorCode.DECOMPRESS_CHECKSUM_ERROR).toBe(20);
        expect(KtxCreateStorage.NO_STORAGE).toBe(0);
        expect(KtxCreateStorage.ALLOC_STORAGE).toBe(1);
        expect(KtxTranscodeFlags.NONE).toBe(0);
        expect(KtxTranscodeFlags.PVRTC_DECODE_TO_NEXT_POW2).toBe(2);
        expect(KtxTranscodeFlags.TRANSCODE_ALPHA_DATA_TO_OPAQUE_FORMATS).toBe(4);
        expect(KtxTranscodeFlags.HIGH_QUALITY).toBe(32);
        expect(KtxTranscodeFlags.HIGH_QUALITY | KtxTranscodeFlags.PVRTC_DECODE_TO_NEXT_POW2).toBe(34);
        expect(KtxTranscodeFormat.ETC1_RGB).toBe(0);
        expect(KtxTranscodeFormat.BC7_RGBA).toBe(6);
        expect(KtxTranscodeFormat.RGBA32).toBe(13);
        expect(KtxTranscodeFormat.BC1_OR_3).toBe(23);
        expect(KtxTranscodeFormat.NO_SELECTION).toBe(2147483647);
        expect(KtxUastcFlags.LEVEL_DEFAULT).toBe(2);
        expect(KtxUastcFlags.LEVEL_MASK).toBe(15);
        expect(KtxUastcFlags.FAVOR_UASTC_ERROR).toBe(8);
        expect((KtxUastcFlags.LEVEL_DEFAULT | KtxUastcFlags.FAVOR_UASTC_ERROR) & KtxUastcFlags.LEVEL_MASK).toBe(10);
        expect((KtxUastcFlags.LEVEL_DEFAULT | KtxUastcFlags.FAVOR_BC7_ERROR) & KtxUastcFlags.LEVEL_MASK).toBe(2);
        expect(VkFormat.R8G8B8A8_SRGB).toBe(43);
        expect(VkFormat.BC7_UNORM_BLOCK).toBe(145);
        expect(VkFormat.BC7_SRGB_BLOCK).toBe(146);
        expect(VkFormat.G8B8G8R8_422_UNORM_KHR).toBe(VkFormat.G8B8G8R8_422_UNORM);
        expect(VkFormat.ASTC_4X4_SFLOAT_BLOCK_EXT).toBe(VkFormat.ASTC_4X4_SFLOAT_BLOCK);
    });

    it("lists every libktx ktx_error_code_e value except the max alias", () => {
        const names = [
            "SUCCESS",
            "FILE_DATA_ERROR",
            "FILE_ISPIPE",
            "FILE_OPEN_FAILED",
            "FILE_OVERFLOW",
            "FILE_READ_ERROR",
            "FILE_SEEK_ERROR",
            "FILE_UNEXPECTED_EOF",
            "FILE_WRITE_ERROR",
            "GL_ERROR",
            "INVALID_OPERATION",
            "INVALID_VALUE",
            "NOT_FOUND",
            "OUT_OF_MEMORY",
            "TRANSCODE_FAILED",
            "UNKNOWN_FILE_FORMAT",
            "UNSUPPORTED_TEXTURE_TYPE",
            "UNSUPPORTED_FEATURE",
            "LIBRARY_NOT_LINKED",
            "DECOMPRESS_LENGTH_ERROR",
            "DECOMPRESS_CHECKSUM_ERROR",
        ] as const;

        names.forEach((name, value) => {
            expect(KtxErrorCode[name]).toBe(value);
            expect(KtxErrorCode[value]).toBe(name);
        });

        expect(Object.prototype.hasOwnProperty.call(KtxErrorCode, "ERROR_MAX_ENUM")).toBe(false);
    });
});

describe("public types", () => {
    it("accepts a create-info object from the package entry point", () => {
        const createInfo: IKtxTextureCreateInfo = {
            baseWidth: 256,
            baseHeight: 256,
            vkFormat: VkFormat.R8G8B8A8_SRGB,
            numLevels: 1,
        };
        const factory: IKtx2Factory = {
            async initializeAsync() {
                return undefined;
            },
            async loadAsync() {
                throw new Error("not used");
            },
            create() {
                throw new Error("not used");
            },
            createFromBuffer() {
                throw new Error("not used");
            },
        };

        expect(createInfo.vkFormat).toBe(VkFormat.R8G8B8A8_SRGB);
        expect(factory).toBeDefined();
        expect(TextureFormatInfo.fromVkFormat(VkFormat.BC7_SRGB_BLOCK).getDataSize(256, 256)).toBe(65536);
    });
});
