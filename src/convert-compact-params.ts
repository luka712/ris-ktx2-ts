import type {VkFormat} from "./vk-format";

/**
 * Parameters for {@link Ktx2Texture.convertCompact}.
 *
 * The texture must hold uncompressed RGBA8 data.
 */
export interface ConvertCompactParams {

    /**
     * Compact Vulkan format to convert to.
     *
     * Supported formats: {@link VkFormat.R4G4B4A4_UNORM_PACK16},
     * {@link VkFormat.R5G6B5_UNORM_PACK16}, and
     * {@link VkFormat.R5G5B5A1_UNORM_PACK16}.
     */
    vkFormat: VkFormat;
}
