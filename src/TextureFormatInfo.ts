import { VkFormat } from "./VkFormat";

/**
 * Describes how a texture format is laid out in memory, in blocks.
 *
 * For uncompressed formats a block is one pixel:
 * `blockWidth` and `blockHeight` are `1`, and `bytesPerBlock` is the bytes per pixel.
 *
 * For compressed formats such as BC7, a block is a group of pixels
 * (typically 4×4) stored in a fixed number of bytes.
 */
export class TextureFormatInfo {
    /** Width of one block, in pixels. */
    public readonly blockWidth: number;

    /** Height of one block, in pixels. */
    public readonly blockHeight: number;

    /** Depth of one block, in pixels. */
    public readonly blockDepth: number;

    /** Size of one block, in bytes. */
    public readonly bytesPerBlock: number;

    /** Number of channels that this block uses. */
    public readonly channels: number;

    /**
     * Average number of bytes used per pixel.
     *
     * For uncompressed formats this is the bytes per pixel.
     * For compressed formats this is the average storage cost per pixel.
     */
    public get pixelSize(): number {
        return this.bytesPerBlock /
            (this.blockWidth * this.blockHeight * this.blockDepth);
    }

    /**
     * Creates a block-layout description.
     *
     * @param blockWidth - Block width, in pixels.
     * @param blockHeight - Block height, in pixels.
     * @param blockDepth - Block depth, in pixels.
     * @param bytesPerBlock - Bytes stored in one block.
     * @param channels - Number of channels per pixel.
     */
    public constructor(
        blockWidth: number,
        blockHeight: number,
        blockDepth: number,
        bytesPerBlock: number,
        channels: number
    ) {
        this.blockWidth = blockWidth;
        this.blockHeight = blockHeight;
        this.blockDepth = blockDepth;
        this.bytesPerBlock = bytesPerBlock;
        this.channels = channels;
    }

    /**
     * Number of blocks needed to cover `width` pixels.
     *
     * @param width - Texture width, in pixels.
     * @returns Block count, rounded up to a whole block.
     */
    public getBlocksPerRow(width: number): number {
        return Math.ceil(width / this.blockWidth);
    }

    /**
     * Number of block rows needed to cover `height` pixels.
     *
     * @param height - Texture height, in pixels.
     * @returns Block-row count, rounded up to a whole block.
     */
    public getBlocksPerColumn(height: number): number {
        return Math.ceil(height / this.blockHeight);
    }

    /**
     * Number of block slices needed to cover `depth` pixels.
     *
     * @param depth - Texture depth, in pixels.
     * @returns Block-slice count, rounded up to a whole block.
     */
    public getBlocksPerSlice(depth: number): number {
        return Math.ceil(depth / this.blockDepth);
    }

    /**
     * Unaligned number of bytes in one row of blocks.
     *
     * @param width - Texture width, in pixels.
     * @returns Bytes per row, without a 256-byte alignment.
     */
    public getBytesPerRow(width: number): number {
        return this.getBlocksPerRow(width) * this.bytesPerBlock;
    }

    /**
     * WebGPU `bytesPerRow` for `width`.
     *
     * WebGPU requires `bytesPerRow` to be a multiple of 256.
     *
     * @param width - Texture width, in pixels.
     * @returns `getBytesPerRow(width)` rounded up to a multiple of 256.
     */
    public getAlignedBytesPerRow(width: number): number {
        const bytesPerRow = this.getBytesPerRow(width);
        return Math.ceil(bytesPerRow / 256) * 256;
    }

    /**
     * Byte size of one 2D mip level.
     *
     * @param width - Level width, in pixels.
     * @param height - Level height, in pixels.
     * @returns Level size, in bytes.
     */
    public getDataSize(width: number, height: number): number {
        const blocksX = this.getBlocksPerRow(width);
        const blocksY = this.getBlocksPerColumn(height);

        return blocksX * blocksY * this.bytesPerBlock;
    }

    /**
     * Byte size of one 3D mip level.
     *
     * @param width - Level width, in pixels.
     * @param height - Level height, in pixels.
     * @param depth - Level depth, in pixels.
     * @returns Level size, in bytes.
     */
    public getDataSize3D(
        width: number,
        height: number,
        depth: number
    ): number {
        const blocksX = this.getBlocksPerRow(width);
        const blocksY = this.getBlocksPerColumn(height);
        const blocksZ = this.getBlocksPerSlice(depth);

        return blocksX * blocksY * blocksZ * this.bytesPerBlock;
    }

    /**
     * BC1 RGB layout: 4×4 blocks, 8 bytes per block, 3 channels.
     *
     * @returns The BC1 RGB {@link TextureFormatInfo}.
     */
    public static bc1Rgb(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 8, 3);
    }

    /**
     * BC1 RGBA layout: 4×4 blocks, 8 bytes per block, 4 channels with 1-bit alpha.
     *
     * @returns The BC1 RGBA {@link TextureFormatInfo}.
     */
    public static bc1Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 8, 4);
    }

    /**
     * BC2 layout: 4×4 blocks, 16 bytes per block.
     *
     * @returns The BC2 {@link TextureFormatInfo}.
     */
    public static bc2(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 16, 4);
    }

    /**
     * BC3 layout: 4×4 blocks, 16 bytes per block.
     *
     * @returns The BC3 {@link TextureFormatInfo}.
     */
    public static bc3(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 16, 4);
    }

    /**
     * BC4 layout: 4×4 blocks, 8 bytes per block.
     *
     * @returns The BC4 {@link TextureFormatInfo}.
     */
    public static bc4(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 8, 1);
    }

    /**
     * BC5 layout: 4×4 blocks, 16 bytes per block.
     *
     * @returns The BC5 {@link TextureFormatInfo}.
     */
    public static bc5(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 16, 2);
    }

    /**
     * EAC R11 layout: 4×4 blocks, 8 bytes per block.
     *
     * @returns The EAC R11 {@link TextureFormatInfo}.
     */
    public static eacR11(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 8, 1);
    }

    /**
     * EAC RG11 layout: 4×4 blocks, 16 bytes per block.
     *
     * @returns The EAC RG11 {@link TextureFormatInfo}.
     */
    public static eacRg11(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 16, 2);
    }

    /**
     * BC7 layout: 4×4 blocks, 16 bytes per block.
     *
     * @returns The BC7 {@link TextureFormatInfo}.
     */
    public static bc7(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 16, 4);
    }

    /**
     * ETC1 layout: 4×4 blocks, 8 bytes per block.
     *
     * @returns The ETC1 {@link TextureFormatInfo}.
     */
    public static etc1(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 8, 3);
    }

    /**
     * ETC2 RGB layout: 4×4 blocks, 8 bytes per block.
     *
     * @returns The ETC2 RGB {@link TextureFormatInfo}.
     */
    public static etc2Rgb() {
        return new TextureFormatInfo(4, 4, 1, 8, 3);
    }

    /**
     * ETC2 RGB A1
     *
     * @returns The ETC2 RGB A1 {@link TextureFormatInfo}.
     */
    public static etc2Rgba1() {
        return new TextureFormatInfo(4, 4, 1, 8, 4);
    }

    /**
     * ETC2 RGBA layout: 4×4 blocks, 16 bytes per block.
     *
     * @returns The ETC2 RGBA {@link TextureFormatInfo}.
     */
    public static etc2Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 16, 4);
    }

    /**
     * ASTC 4×4 RGBA layout: 4×4 blocks, 16 bytes per block.
     *
     * @returns The ASTC 4×4 RGBA {@link TextureFormatInfo}.
     */
    public static astc4x4Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 16, 4);
    }

    /**
     * ASTC 5×4 RGBA layout: 5×4 blocks, 16 bytes per block.
     *
     * @returns The ASTC 5×4 RGBA {@link TextureFormatInfo}.
     */
    public static astc5x4Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(5, 4, 1, 16, 4);
    }

    /**
     * ASTC 5×5 RGBA layout: 5×5 blocks, 16 bytes per block.
     *
     * @returns The ASTC 5×5 RGBA {@link TextureFormatInfo}.
     */
    public static astc5x5Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(5, 5, 1, 16, 4);
    }

    /**
     * ASTC 6×5 RGBA layout: 6×5 blocks, 16 bytes per block.
     *
     * @returns The ASTC 6×5 RGBA {@link TextureFormatInfo}.
     */
    public static astc6x5Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(6, 5, 1, 16, 4);
    }

    /**
     * ASTC 6×6 RGBA layout: 6×6 blocks, 16 bytes per block.
     *
     * @returns The ASTC 6×6 RGBA {@link TextureFormatInfo}.
     */
    public static astc6x6Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(6, 6, 1, 16, 4);
    }

    /**
     * ASTC 8×5 RGBA layout: 8×5 blocks, 16 bytes per block.
     *
     * @returns The ASTC 8×5 RGBA {@link TextureFormatInfo}.
     */
    public static astc8x5Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(8, 5, 1, 16, 4);
    }

    /**
     * ASTC 8×6 RGBA layout: 8×6 blocks, 16 bytes per block.
     *
     * @returns The ASTC 8×6 RGBA {@link TextureFormatInfo}.
     */
    public static astc8x6Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(8, 6, 1, 16, 4);
    }

    /**
     * ASTC 10×5 RGBA layout: 10×5 blocks, 16 bytes per block.
     *
     * @returns The ASTC 10×5 RGBA {@link TextureFormatInfo}.
     */
    public static astc10x5Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(10, 5, 1, 16, 4);
    }

    /**
     * ASTC 10×6 RGBA layout: 10×6 blocks, 16 bytes per block.
     *
     * @returns The ASTC 10×6 RGBA {@link TextureFormatInfo}.
     */
    public static astc10x6Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(10, 6, 1, 16, 4);
    }

    /**
     * ASTC 8×8 RGBA layout: 8×8 blocks, 16 bytes per block.
     *
     * @returns The ASTC 8×8 RGBA {@link TextureFormatInfo}.
     */
    public static astc8x8Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(8, 8, 1, 16, 4);
    }

    /**
     * ASTC 10×8 RGBA layout: 10×8 blocks, 16 bytes per block.
     *
     * @returns The ASTC 10×8 RGBA {@link TextureFormatInfo}.
     */
    public static astc10x8Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(10, 8, 1, 16, 4);
    }

    /**
     * ASTC 10×10 RGBA layout: 10×10 blocks, 16 bytes per block.
     *
     * @returns The ASTC 10×10 RGBA {@link TextureFormatInfo}.
     */
    public static astc10x10Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(10, 10, 1, 16, 4);
    }

    /**
     * ASTC 12×10 RGBA layout: 12×10 blocks, 16 bytes per block.
     *
     * @returns The ASTC 12×10 RGBA {@link TextureFormatInfo}.
     */
    public static astc12x10Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(12, 10, 1, 16, 4);
    }

    /**
     * ASTC 12×12 RGBA layout: 12×12 blocks, 16 bytes per block.
     *
     * @returns The ASTC 12×12 RGBA {@link TextureFormatInfo}.
     */
    public static astc12x12Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(12, 12, 1, 16, 4);
    }

    // 3D ASTC formats

    /**
     * ASTC 3×3×3 RGBA layout: 3×3×3 blocks, 16 bytes per block.
     *
     * @returns The ASTC 3×3×3 RGBA {@link TextureFormatInfo}.
     */
    public static astc3x3x3Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(3, 3, 3, 16, 4);
    }

    /**
     * ASTC 4×3×3 RGBA layout: 4×3×3 blocks, 16 bytes per block.
     *
     * @returns The ASTC 4×3×3 RGBA {@link TextureFormatInfo}.
     */
    public static astc4x3x3Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(4, 3, 3, 16, 4);
    }

    /**
     * ASTC 4×4×3 RGBA layout: 4×4×3 blocks, 16 bytes per block.
     *
     * @returns The ASTC 4×4×3 RGBA {@link TextureFormatInfo}.
     */
    public static astc4x4x3Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 3, 16, 4);
    }

    /**
     * ASTC 4×4×4 RGBA layout: 4×4×4 blocks, 16 bytes per block.
     *
     * @returns The ASTC 4×4×4 RGBA {@link TextureFormatInfo}.
     */
    public static astc4x4x4Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 4, 16, 4);
    }

    /**
     * ASTC 5×4×4 RGBA layout: 5×4×4 blocks, 16 bytes per block.
     *
     * @returns The ASTC 5×4×4 RGBA {@link TextureFormatInfo}.
     */
    public static astc5x4x4Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(5, 4, 4, 16, 4);
    }

    /**
     * ASTC 5×5×4 RGBA layout: 5×5×4 blocks, 16 bytes per block.
     *
     * @returns The ASTC 5×5×4 RGBA {@link TextureFormatInfo}.
     */
    public static astc5x5x4Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(5, 5, 4, 16, 4);
    }

    /**
     * ASTC 5×5×5 RGBA layout: 5×5×5 blocks, 16 bytes per block.
     *
     * @returns The ASTC 5×5×5 RGBA {@link TextureFormatInfo}.
     */
    public static astc5x5x5Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(5, 5, 5, 16, 4);
    }

    /**
     * ASTC 6×5×5 RGBA layout: 6×5×5 blocks, 16 bytes per block.
     *
     * @returns The ASTC 6×5×5 RGBA {@link TextureFormatInfo}.
     */
    public static astc6x5x5Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(6, 5, 5, 16, 4);
    }

    /**
     * ASTC 6×6×5 RGBA layout: 6×6×5 blocks, 16 bytes per block.
     *
     * @returns The ASTC 6×6×5 RGBA {@link TextureFormatInfo}.
     */
    public static astc6x6x5Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(6, 6, 5, 16, 4);
    }

    /**
     * ASTC 6×6×6 RGBA layout: 6×6×6 blocks, 16 bytes per block.
     *
     * @returns The ASTC 6×6×6 RGBA {@link TextureFormatInfo}.
     */
    public static astc6x6x6Rgba(): TextureFormatInfo {
        return new TextureFormatInfo(6, 6, 6, 16, 4);
    }

    /**
     * PVRTC1 RGB 2bpp layout: 8×4 blocks, 8 bytes per block.
     *
     * Legacy: PVRTC is superseded by ASTC. Prefer ASTC for new content.
     *
     * @returns The PVRTC1 2bpp RGB {@link TextureFormatInfo}.
     */
    public static pvrtc1Rgb2Bpp(): TextureFormatInfo {
        return new TextureFormatInfo(8, 4, 1, 8, 3);
    }

    /**
     * PVRTC1 RGB 4bpp layout: 4×4 blocks, 8 bytes per block.
     *
     * Legacy: PVRTC is superseded by ASTC. Prefer ASTC for new content.
     *
     * @returns The PVRTC1 4bpp RGB {@link TextureFormatInfo}.
     */
    public static pvrtc1Rgb4Bpp(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 8, 3);
    }

    /**
     * PVRTC1 RGBA 2bpp layout: 8×4 blocks, 8 bytes per block.
     *
     * Legacy: PVRTC is superseded by ASTC. Prefer ASTC for new content.
     *
     * @returns The PVRTC1 2bpp RGBA {@link TextureFormatInfo}.
     */
    public static pvrtc1Rgba2Bpp(): TextureFormatInfo {
        return new TextureFormatInfo(8, 4, 1, 8, 4);
    }

    /**
     * PVRTC1 RGBA 4bpp layout: 4×4 blocks, 8 bytes per block.
     *
     * Legacy: PVRTC is superseded by ASTC. Prefer ASTC for new content.
     *
     * @returns The PVRTC1 4bpp RGBA {@link TextureFormatInfo}.
     */
    public static pvrtc1Rgba4Bpp(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 8, 4);
    }

    /**
     * PVRTC2 4bpp RGBA layout: 4×4 blocks, 8 bytes per block.
     *
     * Legacy: PVRTC is superseded by ASTC. Prefer ASTC for new content.
     *
     * @returns The PVRTC2 4bpp RGBA {@link TextureFormatInfo}.
     */
    public static pvrtc2Rgba4Bpp(): TextureFormatInfo {
        return new TextureFormatInfo(4, 4, 1, 8, 4);
    }

    /**
     * PVRTC2 2bpp RGBA layout: 8×4 blocks, 8 bytes per block.
     *
     * Legacy: PVRTC is superseded by ASTC. Prefer ASTC for new content.
     *
     * @returns The PVRTC2 2bpp RGBA {@link TextureFormatInfo}.
     */
    public static pvrtc2Rgba2Bpp(): TextureFormatInfo {
        return new TextureFormatInfo(8, 4, 1, 8, 4);
    }

    /**
     * Uncompressed 8-bit 1-channel layout: 1×1 blocks, 1 byte per pixel.
     *
     * @returns The 1-byte {@link TextureFormatInfo}.
     */
    public static r8(): TextureFormatInfo {
        return new TextureFormatInfo(1, 1, 1, 1, 1);
    }

    /**
     * Uncompressed 8-bit 2-channel layout: 1×1 blocks, 2 bytes per pixel.
     *
     * @returns The 2-byte {@link TextureFormatInfo}.
     */
    public static rg8(): TextureFormatInfo {
        return new TextureFormatInfo(1, 1, 1, 2, 2);
    }

    /**
     * Uncompressed 8-bit 3-channel layout: 1×1 blocks, 3 bytes per pixel.
     *
     * Channel order does not change the size. `B8G8R8_*` uses this same layout.
     *
     * @returns The 3-byte {@link TextureFormatInfo}.
     */
    public static rgb8(): TextureFormatInfo {
        return new TextureFormatInfo(1, 1, 1, 3, 3);
    }

    /**
     * Uncompressed 8-bit 4-channel layout: 1×1 blocks, 4 bytes per pixel.
     *
     * Channel order does not change the size. `B8G8R8A8_*` and
     * `A8B8G8R8_*_PACK32` use this same layout.
     *
     * @returns The 4-byte {@link TextureFormatInfo}.
     */
    public static rgba8(): TextureFormatInfo {
        return new TextureFormatInfo(1, 1, 1, 4, 4);
    }

    /**
     * Uncompressed 4-bit RGBA layout: 1×1 blocks, 2 bytes per pixel.
     *
     * `R4G4B4A4_UNORM_PACK16` and `B4G4R4A4_UNORM_PACK16` share this size.
     *
     * @returns The 2-byte {@link TextureFormatInfo}.
     */
    public static rgba4444(): TextureFormatInfo {
        return new TextureFormatInfo(1, 1, 1, 2, 4);
    }

    /**
     * Uncompressed 5-6-5 RGB layout: 1×1 blocks, 2 bytes per pixel.
     *
     * `R5G6B5_UNORM_PACK16` and `B5G6R5_UNORM_PACK16` share this size.
     *
     * @returns The 2-byte {@link TextureFormatInfo}.
     */
    public static rgb565(): TextureFormatInfo {
        return new TextureFormatInfo(1, 1, 1, 2, 3);
    }

    /**
     * Uncompressed 5-5-5-1 RGBA layout: 1×1 blocks, 2 bytes per pixel.
     *
     * `R5G5B5A1_UNORM_PACK16`, `B5G5R5A1_UNORM_PACK16`, and
     * `A1R5G5B5_UNORM_PACK16` share this size.
     *
     * @returns The 2-byte {@link TextureFormatInfo}.
     */
    public static rgb5a1(): TextureFormatInfo {
        return new TextureFormatInfo(1, 1, 1, 2, 4);
    }

    /**
     * `D24_UNORM_S8_UINT` layout: 4 bytes per pixel.
     *
     * @returns The depth/stencil {@link TextureFormatInfo}.
     */
    public static depth24Stencil8(): TextureFormatInfo {
        return new TextureFormatInfo(1, 1, 1, 4, 2);
    }

    /**
     * `D32_SFLOAT` layout: 4 bytes per pixel.
     *
     * @returns The 32-bit float depth {@link TextureFormatInfo}.
     */
    public static depth32Float(): TextureFormatInfo {
        return new TextureFormatInfo(1, 1, 1, 4, 1);
    }

    /**
     * Block layout for a Vulkan format this package knows how to size.
     *
     * sRGB, signed, integer, and scaled variants share the block size of the
     * matching unsigned normalized format. Channel order does not change the
     * byte size.
     *
     * - `R8_*` uses {@link TextureFormatInfo.r8}.
     * - `R8G8_*` uses {@link TextureFormatInfo.rg8}.
     * - `R8G8B8_*` and `B8G8R8_*` use {@link TextureFormatInfo.rgb8}.
     * - `R8G8B8A8_*`, `B8G8R8A8_*`, and `A8B8G8R8_*_PACK32` use {@link TextureFormatInfo.rgba8}.
     * - `R4G4B4A4_UNORM_PACK16` and `B4G4R4A4_UNORM_PACK16` use {@link TextureFormatInfo.rgba4444}.
     * - `R5G6B5_UNORM_PACK16` and `B5G6R5_UNORM_PACK16` use {@link TextureFormatInfo.rgb565}.
     * - `R5G5B5A1_UNORM_PACK16`, `B5G5R5A1_UNORM_PACK16`, and `A1R5G5B5_UNORM_PACK16` use {@link TextureFormatInfo.rgb5a1}.
     * - `D24_UNORM_S8_UINT` uses {@link TextureFormatInfo.depth24Stencil8}.
     * - `D32_SFLOAT` uses {@link TextureFormatInfo.depth32Float}.
     * - `BC1_RGB_*_BLOCK` uses {@link TextureFormatInfo.bc1Rgb}, and `BC1_RGBA_*_BLOCK` uses {@link TextureFormatInfo.bc1Rgba}.
     * - `BC2_UNORM_BLOCK` and `BC2_SRGB_BLOCK` use {@link TextureFormatInfo.bc2}.
     * - `BC3_UNORM_BLOCK` and `BC3_SRGB_BLOCK` use {@link TextureFormatInfo.bc3}.
     * - `BC4_UNORM_BLOCK` and `BC4_SNORM_BLOCK` use {@link TextureFormatInfo.bc4}.
     * - `BC5_UNORM_BLOCK` and `BC5_SNORM_BLOCK` use {@link TextureFormatInfo.bc5}.
     * - `BC7_UNORM_BLOCK` and `BC7_SRGB_BLOCK` use {@link TextureFormatInfo.bc7}.
     * - `ETC2_R8G8B8_*_BLOCK` uses {@link TextureFormatInfo.etc2Rgb}.
     * - `ETC2_R8G8B8A1_*_BLOCK` uses {@link TextureFormatInfo.etc2Rgba1}.
     * - `ETC2_R8G8B8A8_UNORM_BLOCK` and `ETC2_R8G8B8A8_SRGB_BLOCK` use {@link TextureFormatInfo.etc2Rgba}.
     * - `EAC_R11_UNORM_BLOCK` and `EAC_R11_SNORM_BLOCK` use {@link TextureFormatInfo.eacR11}.
     * - `EAC_R11G11_UNORM_BLOCK` and `EAC_R11G11_SNORM_BLOCK` use {@link TextureFormatInfo.eacRg11}.
     * - `PVRTC1_*_BLOCK_IMG` and `PVRTC2_*_BLOCK_IMG` use the PVRTC layout with
     *   the same bits per pixel. Vulkan does not separate PVRTC1 RGB from RGBA,
     *   so PVRTC1 formats return the RGBA layout, which has the same size.
     *   PVRTC is legacy.
     * - Every 2D `ASTC_*_UNORM_BLOCK`, `ASTC_*_SRGB_BLOCK`, and
     *   `ASTC_*_SFLOAT_BLOCK` format uses the layout with its block
     *   size, for example {@link TextureFormatInfo.astc6x6Rgba} for `ASTC_6X6_SRGB_BLOCK`.
     *
     * @param vkFormat - Vulkan format.
     * @returns The matching layout.
     * @throws {Error} When `vkFormat` has no layout in this package.
     */
    public static fromVkFormat(vkFormat: VkFormat): TextureFormatInfo {
        switch (vkFormat) {
            case VkFormat.R8_UNORM:
            case VkFormat.R8_SNORM:
            case VkFormat.R8_USCALED:
            case VkFormat.R8_SSCALED:
            case VkFormat.R8_UINT:
            case VkFormat.R8_SINT:
            case VkFormat.R8_SRGB:
                return this.r8();
            case VkFormat.R8G8_UNORM:
            case VkFormat.R8G8_SNORM:
            case VkFormat.R8G8_USCALED:
            case VkFormat.R8G8_SSCALED:
            case VkFormat.R8G8_UINT:
            case VkFormat.R8G8_SINT:
            case VkFormat.R8G8_SRGB:
                return this.rg8();
            case VkFormat.R8G8B8_UNORM:
            case VkFormat.R8G8B8_SNORM:
            case VkFormat.R8G8B8_USCALED:
            case VkFormat.R8G8B8_SSCALED:
            case VkFormat.R8G8B8_UINT:
            case VkFormat.R8G8B8_SINT:
            case VkFormat.R8G8B8_SRGB:
            case VkFormat.B8G8R8_UNORM:
            case VkFormat.B8G8R8_SNORM:
            case VkFormat.B8G8R8_USCALED:
            case VkFormat.B8G8R8_SSCALED:
            case VkFormat.B8G8R8_UINT:
            case VkFormat.B8G8R8_SINT:
            case VkFormat.B8G8R8_SRGB:
                return this.rgb8();
            case VkFormat.R8G8B8A8_UNORM:
            case VkFormat.R8G8B8A8_SNORM:
            case VkFormat.R8G8B8A8_USCALED:
            case VkFormat.R8G8B8A8_SSCALED:
            case VkFormat.R8G8B8A8_UINT:
            case VkFormat.R8G8B8A8_SINT:
            case VkFormat.R8G8B8A8_SRGB:
            case VkFormat.B8G8R8A8_UNORM:
            case VkFormat.B8G8R8A8_SNORM:
            case VkFormat.B8G8R8A8_USCALED:
            case VkFormat.B8G8R8A8_SSCALED:
            case VkFormat.B8G8R8A8_UINT:
            case VkFormat.B8G8R8A8_SINT:
            case VkFormat.B8G8R8A8_SRGB:
            case VkFormat.A8B8G8R8_UNORM_PACK32:
            case VkFormat.A8B8G8R8_SNORM_PACK32:
            case VkFormat.A8B8G8R8_USCALED_PACK32:
            case VkFormat.A8B8G8R8_SSCALED_PACK32:
            case VkFormat.A8B8G8R8_UINT_PACK32:
            case VkFormat.A8B8G8R8_SINT_PACK32:
            case VkFormat.A8B8G8R8_SRGB_PACK32:
                return this.rgba8();
            case VkFormat.R4G4B4A4_UNORM_PACK16:
            case VkFormat.B4G4R4A4_UNORM_PACK16:
                return this.rgba4444();
            case VkFormat.R5G6B5_UNORM_PACK16:
            case VkFormat.B5G6R5_UNORM_PACK16:
                return this.rgb565();
            case VkFormat.R5G5B5A1_UNORM_PACK16:
            case VkFormat.B5G5R5A1_UNORM_PACK16:
            case VkFormat.A1R5G5B5_UNORM_PACK16:
                return this.rgb5a1();
            case VkFormat.D24_UNORM_S8_UINT:
                return this.depth24Stencil8();
            case VkFormat.D32_SFLOAT:
                return this.depth32Float();
            case VkFormat.BC7_UNORM_BLOCK:
            case VkFormat.BC7_SRGB_BLOCK:
                return this.bc7();
            case VkFormat.BC1_RGB_UNORM_BLOCK:
            case VkFormat.BC1_RGB_SRGB_BLOCK:
                return this.bc1Rgb();
            case VkFormat.BC1_RGBA_UNORM_BLOCK:
            case VkFormat.BC1_RGBA_SRGB_BLOCK:
                return this.bc1Rgba();
            case VkFormat.BC2_UNORM_BLOCK:
            case VkFormat.BC2_SRGB_BLOCK:
                return this.bc2();
            case VkFormat.BC3_UNORM_BLOCK:
            case VkFormat.BC3_SRGB_BLOCK:
                return this.bc3();
            case VkFormat.BC4_UNORM_BLOCK:
            case VkFormat.BC4_SNORM_BLOCK:
                return this.bc4();
            case VkFormat.BC5_UNORM_BLOCK:
            case VkFormat.BC5_SNORM_BLOCK:
                return this.bc5();
            case VkFormat.ETC2_R8G8B8_UNORM_BLOCK:
            case VkFormat.ETC2_R8G8B8_SRGB_BLOCK:
                return this.etc2Rgb();
            case VkFormat.ETC2_R8G8B8A1_UNORM_BLOCK:
            case VkFormat.ETC2_R8G8B8A1_SRGB_BLOCK:
                return this.etc2Rgba1();
            case VkFormat.ETC2_R8G8B8A8_UNORM_BLOCK:
            case VkFormat.ETC2_R8G8B8A8_SRGB_BLOCK:
                return this.etc2Rgba();
            case VkFormat.EAC_R11_UNORM_BLOCK:
            case VkFormat.EAC_R11_SNORM_BLOCK:
                return this.eacR11();
            case VkFormat.EAC_R11G11_UNORM_BLOCK:
            case VkFormat.EAC_R11G11_SNORM_BLOCK:
                return this.eacRg11();

            // ASTC 2D formats
            case VkFormat.ASTC_4X4_UNORM_BLOCK:
            case VkFormat.ASTC_4X4_SRGB_BLOCK:
            case VkFormat.ASTC_4X4_SFLOAT_BLOCK:
                return this.astc4x4Rgba();
            case VkFormat.ASTC_5X4_UNORM_BLOCK:
            case VkFormat.ASTC_5X4_SRGB_BLOCK:
            case VkFormat.ASTC_5X4_SFLOAT_BLOCK:
                return this.astc5x4Rgba();
            case VkFormat.ASTC_5X5_UNORM_BLOCK:
            case VkFormat.ASTC_5X5_SRGB_BLOCK:
            case VkFormat.ASTC_5X5_SFLOAT_BLOCK:
                return this.astc5x5Rgba();
            case VkFormat.ASTC_6X5_UNORM_BLOCK:
            case VkFormat.ASTC_6X5_SRGB_BLOCK:
            case VkFormat.ASTC_6X5_SFLOAT_BLOCK:
                return this.astc6x5Rgba();
            case VkFormat.ASTC_6X6_UNORM_BLOCK:
            case VkFormat.ASTC_6X6_SRGB_BLOCK:
            case VkFormat.ASTC_6X6_SFLOAT_BLOCK:
                return this.astc6x6Rgba();
            case VkFormat.ASTC_8X5_UNORM_BLOCK:
            case VkFormat.ASTC_8X5_SRGB_BLOCK:
            case VkFormat.ASTC_8X5_SFLOAT_BLOCK:
                return this.astc8x5Rgba();
            case VkFormat.ASTC_8X6_UNORM_BLOCK:
            case VkFormat.ASTC_8X6_SRGB_BLOCK:
            case VkFormat.ASTC_8X6_SFLOAT_BLOCK:
                return this.astc8x6Rgba();
            case VkFormat.ASTC_10X5_UNORM_BLOCK:
            case VkFormat.ASTC_10X5_SRGB_BLOCK:
            case VkFormat.ASTC_10X5_SFLOAT_BLOCK:
                return this.astc10x5Rgba();
            case VkFormat.ASTC_10X6_UNORM_BLOCK:
            case VkFormat.ASTC_10X6_SRGB_BLOCK:
            case VkFormat.ASTC_10X6_SFLOAT_BLOCK:
                return this.astc10x6Rgba();
            case VkFormat.ASTC_8X8_UNORM_BLOCK:
            case VkFormat.ASTC_8X8_SRGB_BLOCK:
            case VkFormat.ASTC_8X8_SFLOAT_BLOCK:
                return this.astc8x8Rgba();
            case VkFormat.ASTC_10X8_UNORM_BLOCK:
            case VkFormat.ASTC_10X8_SRGB_BLOCK:
            case VkFormat.ASTC_10X8_SFLOAT_BLOCK:
                return this.astc10x8Rgba();
            case VkFormat.ASTC_10X10_UNORM_BLOCK:
            case VkFormat.ASTC_10X10_SRGB_BLOCK:
            case VkFormat.ASTC_10X10_SFLOAT_BLOCK:
                return this.astc10x10Rgba();
            case VkFormat.ASTC_12X10_UNORM_BLOCK:
            case VkFormat.ASTC_12X10_SRGB_BLOCK:
            case VkFormat.ASTC_12X10_SFLOAT_BLOCK:
                return this.astc12x10Rgba();
            case VkFormat.ASTC_12X12_UNORM_BLOCK:
            case VkFormat.ASTC_12X12_SRGB_BLOCK:
            case VkFormat.ASTC_12X12_SFLOAT_BLOCK:
                return this.astc12x12Rgba();

            // ASTC 3D formats
            case VkFormat.VK_FORMAT_ASTC_3x3x3_UNORM_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_3x3x3_SRGB_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_3x3x3_SFLOAT_BLOCK_EXT:
                return this.astc3x3x3Rgba();
            case VkFormat.VK_FORMAT_ASTC_4x3x3_UNORM_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_4x3x3_SRGB_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_4x3x3_SFLOAT_BLOCK_EXT:
                return this.astc4x3x3Rgba();
            case VkFormat.VK_FORMAT_ASTC_4x4x3_UNORM_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_4x4x3_SRGB_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_4x4x3_SFLOAT_BLOCK_EXT:
                return this.astc4x4x3Rgba();
            case VkFormat.VK_FORMAT_ASTC_4x4x4_UNORM_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_4x4x4_SRGB_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_4x4x4_SFLOAT_BLOCK_EXT:
                return this.astc4x4x4Rgba();
            case VkFormat.VK_FORMAT_ASTC_5x4x4_UNORM_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_5x4x4_SRGB_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_5x4x4_SFLOAT_BLOCK_EXT:
                return this.astc5x4x4Rgba();
            case VkFormat.VK_FORMAT_ASTC_5x5x4_UNORM_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_5x5x4_SRGB_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_5x5x4_SFLOAT_BLOCK_EXT:
                return this.astc5x5x4Rgba();
            case VkFormat.VK_FORMAT_ASTC_5x5x5_UNORM_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_5x5x5_SRGB_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_5x5x5_SFLOAT_BLOCK_EXT:
                return this.astc5x5x5Rgba();
            case VkFormat.VK_FORMAT_ASTC_6x5x5_UNORM_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_6x5x5_SRGB_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_6x5x5_SFLOAT_BLOCK_EXT:
                return this.astc6x5x5Rgba();
            case VkFormat.VK_FORMAT_ASTC_6x6x5_UNORM_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_6x6x5_SRGB_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_6x6x5_SFLOAT_BLOCK_EXT:
                return this.astc6x6x5Rgba();
            case VkFormat.VK_FORMAT_ASTC_6x6x6_UNORM_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_6x6x6_SRGB_BLOCK_EXT:
            case VkFormat.VK_FORMAT_ASTC_6x6x6_SFLOAT_BLOCK_EXT:
                return this.astc6x6x6Rgba();

            // PVRTC formats
            case VkFormat.PVRTC1_2BPP_UNORM_BLOCK_IMG:
            case VkFormat.PVRTC1_2BPP_SRGB_BLOCK_IMG:
                return this.pvrtc1Rgba2Bpp();
            case VkFormat.PVRTC1_4BPP_UNORM_BLOCK_IMG:
            case VkFormat.PVRTC1_4BPP_SRGB_BLOCK_IMG:
                return this.pvrtc1Rgba4Bpp();
            case VkFormat.PVRTC2_2BPP_UNORM_BLOCK_IMG:
            case VkFormat.PVRTC2_2BPP_SRGB_BLOCK_IMG:
                return this.pvrtc2Rgba2Bpp();
            case VkFormat.PVRTC2_4BPP_UNORM_BLOCK_IMG:
            case VkFormat.PVRTC2_4BPP_SRGB_BLOCK_IMG:
                return this.pvrtc2Rgba4Bpp();
            default:
                throw new Error(`TextureFormatInfo.fromVkFormat has no layout for VkFormat ${vkFormat}.`);
        }
    }
}