import type {VkFormat} from "./vk-format";

/**
 * Parameters for {@link Ktx2Factory.create}, which creates an empty 1D, 2D, 3D,
 * array, or cubemap texture.
 */
export interface KtxTextureCreateInfo {

    /** Width of the base mip level, in pixels. */
    baseWidth: number;

    /** Height of the base mip level, in pixels. */
    baseHeight: number;

    /**
     * Depth of the base mip level, in pixels.
     *
     * @defaultValue 1
     */
    baseDepth?: number;

    /**
     * Number of texture dimensions (`1`, `2`, or `3`).
     *
     * Defaults to `3` when {@link KtxTextureCreateInfo.baseDepth} is greater
     * than `1`, otherwise `2`.
     */
    numDimensions?: number;

    /**
     * Vulkan format of the image data.
     *
     * @defaultValue {@link VkFormat.R8G8B8A8_SRGB}
     */
    vkFormat?: VkFormat;

    /**
     * Number of mip levels.
     *
     * Fill each level yourself with {@link Ktx2Texture.setImageFromMemory}
     * unless {@link KtxTextureCreateInfo.generateMipmaps} is enabled.
     *
     * @defaultValue 1
     */
    numLevels?: number;

    /**
     * Number of array layers. Fill each layer with
     * {@link Ktx2Texture.setImageFromMemory}.
     *
     * @defaultValue 1
     */
    numLayers?: number;

    /**
     * Number of faces. Use 6 for a cubemap. Fill each face with
     * {@link Ktx2Texture.setImageFromMemory}.
     *
     * @defaultValue 1
     */
    numFaces?: number;

    /**
     * Whether the texture is a texture array.
     *
     * @defaultValue false
     */
    isArray?: boolean;

    /**
     * Whether the texture is a cubemap. Set with {@link KtxTextureCreateInfo.numFaces} `6`.
     *
     * @defaultValue false
     */
    isCubemap?: boolean;

    /**
     * Whether mipmaps should be generated.
     *
     * @defaultValue false
     */
    generateMipmaps?: boolean;
}
