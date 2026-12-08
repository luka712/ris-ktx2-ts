import type {VkFormat} from "./VkFormat";

/**
 * Parameters for {@link IKtx2Factory.create}, which creates an empty 2D texture, 2D texture array, or cubemap.
 */
export interface IKtxTextureCreateInfo {

    /** Width of the base mip level, in pixels. */
    baseWidth: number;

    /** Height of the base mip level, in pixels. */
    baseHeight: number;

    /**
     * Vulkan format of the image data.
     *
     * Only {@link VkFormat.R8G8B8A8_UNORM} and {@link VkFormat.R8G8B8A8_SRGB}
     * are supported. Other values make {@link IKtx2Factory.create} throw.
     *
     * @defaultValue {@link VkFormat.R8G8B8A8_SRGB}
     */
    vkFormat?: VkFormat;

    /**
     * Number of mip levels.
     *
     * Mipmaps are not generated. Fill each level yourself with
     * {@link IKtx2Texture.setImageFromMemory}.
     *
     * @defaultValue 1
     */
    numLevels?: number;

    /**
     * Number of array layers. Fill each layer with
     * {@link IKtx2Texture.setImageFromMemory}.
     *
     * @defaultValue 1
     */
    numLayers?: number;

    /**
     * Number of faces. Use 6 for a cubemap. Fill each face with
     * {@link IKtx2Texture.setImageFromMemory}.
     *
     * @defaultValue 1
     */
    numFaces?: number;

    /**
     * Whether the texture is a 2D texture array.
     *
     * @defaultValue false
     */
    isArray?: boolean;

    /**
     * Whether the texture is a cubemap. Set with {@link IKtxTextureCreateInfo.numFaces} `6`.
     *
     * @defaultValue false
     */
    isCubemap?: boolean;
}
