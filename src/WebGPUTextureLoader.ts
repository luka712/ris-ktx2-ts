import type { IKtx2Texture } from "./IKtx2Texture";
import { TextureFormatInfo } from "./TextureFormatInfo";
import { VkFormat } from "./VkFormat";
import type { IGPUUploadParams } from "./IGPUUploadParams";

/** `GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST`. */
const DEFAULT_USAGE = 0x04 | 0x02;

/** `GPUTextureUsage.COPY_DST`, needed by `GPUQueue.writeTexture`. */
const COPY_DST = 0x02;

/**
 * Creates WebGPU textures from {@link IKtx2Texture} data.
 *
 * Supports 2D textures, 2D texture arrays, and cubemaps, with all their mip
 * levels. Upload uncompressed or block-compressed data,
 * for example after {@link IKtx2Texture.transcodeBasis} or
 * {@link IKtx2Texture.compressAstc}.
 *
 * Supported formats: `R8_UNORM`/`_SNORM`/`_UINT`/`_SINT`,
 * `R8G8_UNORM`/`_SNORM`/`_UINT`/`_SINT`, `R8G8B8A8_UNORM`/`_SRGB`,
 * `B8G8R8A8_UNORM`/`_SRGB`, `A8B8G8R8_UNORM_PACK32`/`_SRGB_PACK32`,
 * BC1, BC2, BC3, BC4, BC5, BC7, ETC2 RGB, ETC2 RGB A1, ETC2 RGBA, EAC R11, EAC RG11,
 * and every 2D ASTC block size (UNORM and sRGB).
 * 3-byte `R8G8B8_*` and `B8G8R8_*` formats throw, because WebGPU has none.
 *
 * Request the features your formats need when you create the device:
 * `texture-compression-bc` for BC1, BC2, BC3, BC4, BC5 and BC7, `texture-compression-etc2`
 * for ETC2 and EAC R11/RG11, and `texture-compression-astc` for ASTC.
 *
 * @example
 * ```ts
 * const texture = await factory.loadAsync("/textures/example.ktx2");
 * texture.transcodeBasis(KtxTranscodeFormat.BC7_RGBA, KtxTranscodeFlags.NONE);
 * const gpuTexture = WebGPUTextureLoader.load(device, texture);
 * texture.delete();
 * ```
 *
 * @internal Use {@link IKtx2Texture.gpuUpload} instead.
 */
export class WebGPUTextureLoader {

    /** WebGPU format for each supported `VkFormat`. */
    private static readonly _formatMap: Partial<Record<VkFormat, GPUTextureFormat>> = {
        [VkFormat.R8_UNORM]: "r8unorm",
        [VkFormat.R8_SNORM]: "r8snorm",
        [VkFormat.R8_UINT]: "r8uint",
        [VkFormat.R8_SINT]: "r8sint",
        [VkFormat.R8G8_UNORM]: "rg8unorm",
        [VkFormat.R8G8_SNORM]: "rg8snorm",
        [VkFormat.R8G8_UINT]: "rg8uint",
        [VkFormat.R8G8_SINT]: "rg8sint",
        [VkFormat.R8G8B8A8_UNORM]: "rgba8unorm",
        [VkFormat.R8G8B8A8_SRGB]: "rgba8unorm-srgb",
        [VkFormat.B8G8R8A8_UNORM]: "bgra8unorm",
        [VkFormat.B8G8R8A8_SRGB]: "bgra8unorm-srgb",
        [VkFormat.A8B8G8R8_UNORM_PACK32]: "rgba8unorm",
        [VkFormat.A8B8G8R8_SRGB_PACK32]: "rgba8unorm-srgb",
        [VkFormat.BC1_RGB_UNORM_BLOCK]: "bc1-rgba-unorm",
        [VkFormat.BC1_RGB_SRGB_BLOCK]: "bc1-rgba-unorm-srgb",
        [VkFormat.BC1_RGBA_UNORM_BLOCK]: "bc1-rgba-unorm",
        [VkFormat.BC1_RGBA_SRGB_BLOCK]: "bc1-rgba-unorm-srgb",
        [VkFormat.BC2_UNORM_BLOCK]: "bc2-rgba-unorm",
        [VkFormat.BC2_SRGB_BLOCK]: "bc2-rgba-unorm-srgb",
        [VkFormat.BC3_UNORM_BLOCK]: "bc3-rgba-unorm",
        [VkFormat.BC3_SRGB_BLOCK]: "bc3-rgba-unorm-srgb",
        [VkFormat.BC4_UNORM_BLOCK]: "bc4-r-unorm",
        [VkFormat.BC4_SNORM_BLOCK]: "bc4-r-snorm",
        [VkFormat.BC5_UNORM_BLOCK]: "bc5-rg-unorm",
        [VkFormat.BC5_SNORM_BLOCK]: "bc5-rg-snorm",
        [VkFormat.BC7_UNORM_BLOCK]: "bc7-rgba-unorm",
        [VkFormat.BC7_SRGB_BLOCK]: "bc7-rgba-unorm-srgb",
        [VkFormat.ETC2_R8G8B8_UNORM_BLOCK]: "etc2-rgb8unorm",
        [VkFormat.ETC2_R8G8B8_SRGB_BLOCK]: "etc2-rgb8unorm-srgb",
        [VkFormat.ETC2_R8G8B8A1_UNORM_BLOCK]: "etc2-rgb8a1unorm",
        [VkFormat.ETC2_R8G8B8A1_SRGB_BLOCK]: "etc2-rgb8a1unorm-srgb",
        [VkFormat.ETC2_R8G8B8A8_UNORM_BLOCK]: "etc2-rgba8unorm",
        [VkFormat.ETC2_R8G8B8A8_SRGB_BLOCK]: "etc2-rgba8unorm-srgb",
        [VkFormat.EAC_R11_UNORM_BLOCK]: "eac-r11unorm",
        [VkFormat.EAC_R11_SNORM_BLOCK]: "eac-r11snorm",
        [VkFormat.EAC_R11G11_UNORM_BLOCK]: "eac-rg11unorm",
        [VkFormat.EAC_R11G11_SNORM_BLOCK]: "eac-rg11snorm",
        [VkFormat.ASTC_4X4_UNORM_BLOCK]: "astc-4x4-unorm",
        [VkFormat.ASTC_4X4_SRGB_BLOCK]: "astc-4x4-unorm-srgb",
        [VkFormat.ASTC_5X4_UNORM_BLOCK]: "astc-5x4-unorm",
        [VkFormat.ASTC_5X4_SRGB_BLOCK]: "astc-5x4-unorm-srgb",
        [VkFormat.ASTC_5X5_UNORM_BLOCK]: "astc-5x5-unorm",
        [VkFormat.ASTC_5X5_SRGB_BLOCK]: "astc-5x5-unorm-srgb",
        [VkFormat.ASTC_6X5_UNORM_BLOCK]: "astc-6x5-unorm",
        [VkFormat.ASTC_6X5_SRGB_BLOCK]: "astc-6x5-unorm-srgb",
        [VkFormat.ASTC_6X6_UNORM_BLOCK]: "astc-6x6-unorm",
        [VkFormat.ASTC_6X6_SRGB_BLOCK]: "astc-6x6-unorm-srgb",
        [VkFormat.ASTC_8X5_UNORM_BLOCK]: "astc-8x5-unorm",
        [VkFormat.ASTC_8X5_SRGB_BLOCK]: "astc-8x5-unorm-srgb",
        [VkFormat.ASTC_8X6_UNORM_BLOCK]: "astc-8x6-unorm",
        [VkFormat.ASTC_8X6_SRGB_BLOCK]: "astc-8x6-unorm-srgb",
        [VkFormat.ASTC_8X8_UNORM_BLOCK]: "astc-8x8-unorm",
        [VkFormat.ASTC_8X8_SRGB_BLOCK]: "astc-8x8-unorm-srgb",
        [VkFormat.ASTC_10X5_UNORM_BLOCK]: "astc-10x5-unorm",
        [VkFormat.ASTC_10X5_SRGB_BLOCK]: "astc-10x5-unorm-srgb",
        [VkFormat.ASTC_10X6_UNORM_BLOCK]: "astc-10x6-unorm",
        [VkFormat.ASTC_10X6_SRGB_BLOCK]: "astc-10x6-unorm-srgb",
        [VkFormat.ASTC_10X8_UNORM_BLOCK]: "astc-10x8-unorm",
        [VkFormat.ASTC_10X8_SRGB_BLOCK]: "astc-10x8-unorm-srgb",
        [VkFormat.ASTC_10X10_UNORM_BLOCK]: "astc-10x10-unorm",
        [VkFormat.ASTC_10X10_SRGB_BLOCK]: "astc-10x10-unorm-srgb",
        [VkFormat.ASTC_12X10_UNORM_BLOCK]: "astc-12x10-unorm",
        [VkFormat.ASTC_12X10_SRGB_BLOCK]: "astc-12x10-unorm-srgb",
        [VkFormat.ASTC_12X12_UNORM_BLOCK]: "astc-12x12-unorm",
        [VkFormat.ASTC_12X12_SRGB_BLOCK]: "astc-12x12-unorm-srgb",
    };

    private constructor() {
    }

    /**
     * Creates a 2D, 2D array, or cubemap WebGPU texture and
     * writes every mip level of `ktx` into it.
     *
     * @param gpu - Device that creates the texture.
     * @param ktx - Texture to upload. It must not need transcoding.
     * @param params - Optional upload settings, such as the texture usage.
     * @returns The new texture. Its `mipLevelCount` is {@link IKtx2Texture.numLevels}.
     * @throws {Error} When no device was passed, `ktx` holds Basis Universal
     * data, its format has no WebGPU equivalent here, or the size of a
     * block-compressed texture is not a multiple of its block size.
     */
    public static load(gpu: GPUDevice | null | undefined, ktx: IKtx2Texture, params: IGPUUploadParams = {}): GPUTexture {
        const device = WebGPUTextureLoader._validate(gpu, ktx);

        // If the texture is a cubemap, load it as a cubemap.
        if (ktx.isCubemap) {
            if (ktx.isArray) {
                throw new Error("WebGPUTextureLoader: cubemap arrays are not supported.");
            }
            return WebGPUTextureLoader._loadTextureCube(device, ktx, params);
        }

        // If the texture is a 2D array, load it as a 2D array.
        if (ktx.numLayers > 1) {
            return WebGPUTextureLoader._loadTexture2DArray(device, ktx, params);
        }

        // Else it's plain 2D.
        return WebGPUTextureLoader._loadTexture2D(device, ktx, params);
    }

    private static _validate(gpu: GPUDevice | null | undefined, ktx: IKtx2Texture): GPUDevice {
        if (!gpu) {
            throw new Error("WebGPUTextureLoader: no GPUDevice.");
        }
        if (ktx.needsTranscoding) {
            throw new Error("WebGPUTextureLoader: the texture holds Basis Universal data. Call transcodeBasis first.");
        }
        return gpu;
    }

    private static _loadTexture2D(gpu: GPUDevice, ktx: IKtx2Texture, params: IGPUUploadParams): GPUTexture {
        const format = WebGPUTextureLoader._toGPUTextureFormat(ktx.vkFormat);

        const info = TextureFormatInfo.fromVkFormat(ktx.vkFormat);
        if (ktx.baseWidth % info.blockWidth !== 0 || ktx.baseHeight % info.blockHeight !== 0) {
            throw new Error(
                `WebGPUTextureLoader: ${ktx.baseWidth}×${ktx.baseHeight} is not a multiple of the ` +
                `${info.blockWidth}×${info.blockHeight} block size of ${format}.`,
            );
        }

        const mipLevelCount = Math.max(1, ktx.numLevels);
        const texture = gpu.createTexture({
            label: ktx.filePath,
            size: { width: ktx.baseWidth, height: ktx.baseHeight, depthOrArrayLayers: 1 },
            format,
            mipLevelCount,
            usage: (params.textureUsage ?? DEFAULT_USAGE) | COPY_DST,
        });

        for (let level = 0; level < mipLevelCount; level++) {
            const width = Math.max(1, ktx.baseWidth >> level);
            const height = Math.max(1, ktx.baseHeight >> level);
            const data = ktx.getImage(level, 0, 0);

            gpu.queue.writeTexture(
                { texture, mipLevel: level },
                data as Uint8Array<ArrayBuffer>,
                {
                    offset: 0,
                    bytesPerRow: info.getBytesPerRow(width),
                    rowsPerImage: info.getBlocksPerColumn(height),
                },
                {
                    // Block-compressed copies cover whole blocks.
                    width: info.getBlocksPerRow(width) * info.blockWidth,
                    height: info.getBlocksPerColumn(height) * info.blockHeight,
                    depthOrArrayLayers: 1,
                },
            );
        }

        return texture;
    }

    private static _loadTexture2DArray(gpu: GPUDevice, ktx: IKtx2Texture, params: IGPUUploadParams): GPUTexture {
        const format = WebGPUTextureLoader._toGPUTextureFormat(ktx.vkFormat);

        const info = TextureFormatInfo.fromVkFormat(ktx.vkFormat);
        if (ktx.baseWidth % info.blockWidth !== 0 || ktx.baseHeight % info.blockHeight !== 0) {
            throw new Error(
                `WebGPUTextureLoader: ${ktx.baseWidth}×${ktx.baseHeight} is not a multiple of the ` +
                `${info.blockWidth}×${info.blockHeight} block size of ${format}.`,
            );
        }

        const mipLevelCount = Math.max(1, ktx.numLevels);
        const texture = gpu.createTexture({
            label: ktx.filePath,
            textureBindingViewDimension: "2d-array",
            size: { width: ktx.baseWidth, height: ktx.baseHeight, depthOrArrayLayers: ktx.numLayers },
            format,
            mipLevelCount,
            usage: (params.textureUsage ?? DEFAULT_USAGE) | COPY_DST,
        });

        for (let layer = 0; layer < ktx.numLayers; layer++) {
            for (let level = 0; level < mipLevelCount; level++) {
                const width = Math.max(1, ktx.baseWidth >> level);
                const height = Math.max(1, ktx.baseHeight >> level);
                const data = ktx.getImage(level, layer, 0);

                gpu.queue.writeTexture(
                    { texture, mipLevel: level, origin: { x: 0, y: 0, z: layer } },
                    data as Uint8Array<ArrayBuffer>,
                    {
                        offset: 0,
                        bytesPerRow: info.getBytesPerRow(width),
                        rowsPerImage: info.getBlocksPerColumn(height),
                    },
                    {
                        // Block-compressed copies cover whole blocks.
                        width: info.getBlocksPerRow(width) * info.blockWidth,
                        height: info.getBlocksPerColumn(height) * info.blockHeight,
                        depthOrArrayLayers: 1,
                    },
                );
            }
        }

        return texture;
    }

    private static _loadTextureCube(gpu: GPUDevice, ktx: IKtx2Texture, params: IGPUUploadParams): GPUTexture {
        const format = WebGPUTextureLoader._toGPUTextureFormat(ktx.vkFormat);

        const info = TextureFormatInfo.fromVkFormat(ktx.vkFormat);
        if (ktx.baseWidth % info.blockWidth !== 0 || ktx.baseHeight % info.blockHeight !== 0) {
            throw new Error(
                `WebGPUTextureLoader: ${ktx.baseWidth}×${ktx.baseHeight} is not a multiple of the ` +
                `${info.blockWidth}×${info.blockHeight} block size of ${format}.`,
            );
        }

        const mipLevelCount = Math.max(1, ktx.numLevels);
        const texture = gpu.createTexture({
            label: ktx.filePath,
            textureBindingViewDimension: "cube",
            size: { width: ktx.baseWidth, height: ktx.baseHeight, depthOrArrayLayers: 6 },
            format,
            mipLevelCount,
            usage: (params.textureUsage ?? DEFAULT_USAGE) | COPY_DST,
        });

        for (let level = 0; level < mipLevelCount; level++) {
            const width = Math.max(1, ktx.baseWidth >> level);
            const height = Math.max(1, ktx.baseHeight >> level);
            for (let face = 0; face < 6; face++) {
                const data = ktx.getImage(level, 0, face);

                gpu.queue.writeTexture(
                    { texture, mipLevel: level, origin: { x: 0, y: 0, z: face } },
                    data as Uint8Array<ArrayBuffer>,
                    {
                        offset: 0,
                        bytesPerRow: info.getBytesPerRow(width),
                        rowsPerImage: info.getBlocksPerColumn(height),
                    },
                    {
                        // Block-compressed copies cover whole blocks.
                        width: info.getBlocksPerRow(width) * info.blockWidth,
                        height: info.getBlocksPerColumn(height) * info.blockHeight,
                        depthOrArrayLayers: 1,
                    },
                );
            }

        }

        return texture;
    }

    /**
     * WebGPU format for a `VkFormat`.
     *
     * @param vkFormat - Vulkan format, for example {@link IKtx2Texture.vkFormat}.
     * @returns The matching `GPUTextureFormat`.
     * @throws {Error} When the format is not supported by this loader.
     */
    private static _toGPUTextureFormat(vkFormat: VkFormat): GPUTextureFormat {
        const format = WebGPUTextureLoader._formatMap[vkFormat];
        if (!format && WebGPUTextureLoader._isRgb8(vkFormat)) {
            throw new Error(`WebGPUTextureLoader: VkFormat ${VkFormat[vkFormat]} has no WebGPU format because WebGPU has no 3-byte RGB formats. Use an RGBA format instead.`);
        }
        if (!format) {
            throw new Error(`WebGPUTextureLoader: VkFormat ${VkFormat[vkFormat] ?? vkFormat} has no WebGPU format.`);
        }
        return format;
    }

    /** Whether `vkFormat` is a 3-byte `R8G8B8_*` or `B8G8R8_*` format. */
    private static _isRgb8(vkFormat: VkFormat): boolean {
        return vkFormat >= VkFormat.R8G8B8_UNORM && vkFormat <= VkFormat.B8G8R8_SRGB;
    }
}
