import {describe, expect, it, vi} from "vitest";
import {WebGPUTextureLoader} from "../src/WebGPUTextureLoader";
import {VkFormat} from "../src/VkFormat";
import type {IKtx2Texture} from "../src/IKtx2Texture";

function mockDevice(features: string[] = []) {
    const texture = {};
    return {
        texture,
        device: {
            features: new Set(features),
            createTexture: vi.fn(() => texture),
            queue: {writeTexture: vi.fn()},
        } as unknown as GPUDevice & {createTexture: ReturnType<typeof vi.fn>; queue: {writeTexture: ReturnType<typeof vi.fn>}},
    };
}

function mockKtx(overrides: Partial<IKtx2Texture>): IKtx2Texture {
    return {
        baseWidth: 8, baseHeight: 8, numLevels: 1, numFaces: 1, needsTranscoding: false, vkFormat: VkFormat.R8G8B8A8_SRGB,
        getImage: vi.fn(() => new Uint8Array(16)),
        ...overrides,
    } as unknown as IKtx2Texture;
}

describe("WebGPUTextureLoader", () => {
    it("maps formats", () => {
        const cases: Array<[VkFormat, string]> = [
            [VkFormat.R8G8B8A8_UNORM, "rgba8unorm"],
            [VkFormat.BC7_SRGB_BLOCK, "bc7-rgba-unorm-srgb"],
            [VkFormat.ASTC_4X4_UNORM_BLOCK, "astc-4x4-unorm"],
            [VkFormat.ASTC_12X12_SRGB_BLOCK, "astc-12x12-unorm-srgb"],
            [VkFormat.A8B8G8R8_SRGB_PACK32, "rgba8unorm-srgb"],
            [VkFormat.BC1_RGB_UNORM_BLOCK, "bc1-rgba-unorm"],
            [VkFormat.BC1_RGBA_SRGB_BLOCK, "bc1-rgba-unorm-srgb"],
            [VkFormat.BC2_UNORM_BLOCK, "bc2-rgba-unorm"],
            [VkFormat.ETC2_R8G8B8_SRGB_BLOCK, "etc2-rgb8unorm-srgb"],
            [VkFormat.ETC2_R8G8B8A1_UNORM_BLOCK, "etc2-rgb8a1unorm"],
            [VkFormat.BC4_UNORM_BLOCK, "bc4-r-unorm"],
            [VkFormat.BC4_SNORM_BLOCK, "bc4-r-snorm"],
            [VkFormat.BC5_UNORM_BLOCK, "bc5-rg-unorm"],
            [VkFormat.BC5_SNORM_BLOCK, "bc5-rg-snorm"],
            [VkFormat.R8_UNORM, "r8unorm"],
            [VkFormat.R8_SNORM, "r8snorm"],
            [VkFormat.R8_UINT, "r8uint"],
            [VkFormat.R8_SINT, "r8sint"],
            [VkFormat.R8G8_UNORM, "rg8unorm"],
            [VkFormat.R8G8_SNORM, "rg8snorm"],
            [VkFormat.R8G8_UINT, "rg8uint"],
            [VkFormat.R8G8_SINT, "rg8sint"],
            [VkFormat.EAC_R11_UNORM_BLOCK, "eac-r11unorm"],
            [VkFormat.EAC_R11_SNORM_BLOCK, "eac-r11snorm"],
            [VkFormat.EAC_R11G11_UNORM_BLOCK, "eac-rg11unorm"],
            [VkFormat.EAC_R11G11_SNORM_BLOCK, "eac-rg11snorm"],
        ];
        for (const [vkFormat, format] of cases) {
            const {device} = mockDevice();
            WebGPUTextureLoader.load(device, mockKtx({vkFormat, baseWidth: 12, baseHeight: 12}));
            expect(device.createTexture.mock.calls[0][0].format).toBe(format);
        }
        const {device} = mockDevice();
        expect(() => WebGPUTextureLoader.load(device, mockKtx({vkFormat: VkFormat.UNDEFINED}))).toThrow(/no WebGPU format/);
        expect(() => WebGPUTextureLoader.load(device, mockKtx({vkFormat: VkFormat.R8G8B8_SRGB}))).toThrow(/no 3-byte RGB formats/);
        expect(() => WebGPUTextureLoader.load(device, mockKtx({vkFormat: VkFormat.R8_SRGB}))).toThrow(/no WebGPU format/);
    });

    it("throws without a device or with Basis data", () => {
        expect(() => WebGPUTextureLoader.load(undefined, mockKtx({}))).toThrow(/GPUDevice/);
        const {device} = mockDevice();
        expect(() => WebGPUTextureLoader.load(device, mockKtx({needsTranscoding: true}))).toThrow(/transcodeBasis/);
    });

    it("rejects sizes that are not whole blocks", () => {
        const {device} = mockDevice(["texture-compression-bc"]);
        expect(() => WebGPUTextureLoader.load(device, mockKtx({vkFormat: VkFormat.BC7_UNORM_BLOCK, baseWidth: 6}))).toThrow(/block size/);
    });

    it("writes every mip level with block-aligned copies", () => {
        const {device, texture} = mockDevice(["texture-compression-bc"]);
        const ktx = mockKtx({vkFormat: VkFormat.BC7_UNORM_BLOCK, baseWidth: 8, baseHeight: 8, numLevels: 4});
        const result = WebGPUTextureLoader.load(device, ktx);

        expect(result).toBe(texture);
        expect(device.createTexture).toHaveBeenCalledWith(expect.objectContaining({
            format: "bc7-rgba-unorm", mipLevelCount: 4, size: {width: 8, height: 8, depthOrArrayLayers: 1},
        }));
        const calls = device.queue.writeTexture.mock.calls;
        expect(calls).toHaveLength(4);
        expect(calls[0][2]).toEqual({offset: 0, bytesPerRow: 32, rowsPerImage: 2});
        expect(calls[0][3]).toEqual({width: 8, height: 8, depthOrArrayLayers: 1});
        // 1×1 level still copies one whole 4×4 block.
        expect(calls[3][2]).toEqual({offset: 0, bytesPerRow: 16, rowsPerImage: 1});
        expect(calls[3][3]).toEqual({width: 4, height: 4, depthOrArrayLayers: 1});
    });

    it("uses the requested usage and always adds COPY_DST", () => {
        const {device} = mockDevice();
        WebGPUTextureLoader.load(device, mockKtx({}));
        expect(device.createTexture.mock.calls[0][0].usage).toBe(0x04 | 0x02);
        WebGPUTextureLoader.load(device, mockKtx({}), {textureUsage: 0x04 | 0x10});
        expect(device.createTexture.mock.calls[1][0].usage).toBe(0x04 | 0x10 | 0x02);
    });

    it("uses tight rows for RGBA8", () => {
        const {device} = mockDevice();
        WebGPUTextureLoader.load(device, mockKtx({baseWidth: 5, baseHeight: 3}));
        expect(device.queue.writeTexture.mock.calls[0][2]).toEqual({offset: 0, bytesPerRow: 20, rowsPerImage: 3});
    });

    it("uploads every level of every layer for an array texture", () => {
        const {device} = mockDevice();
        const ktx = mockKtx({numLayers: 3, numLevels: 2, isArray: true});
        WebGPUTextureLoader.load(device, ktx);

        expect(device.createTexture.mock.calls[0][0].size).toEqual({width: 8, height: 8, depthOrArrayLayers: 3});
        expect(device.queue.writeTexture).toHaveBeenCalledTimes(6);
        expect(ktx.getImage).toHaveBeenCalledWith(1, 2, 0);
        expect(device.queue.writeTexture.mock.calls[5][0]).toEqual(expect.objectContaining({mipLevel: 1, origin: {x: 0, y: 0, z: 2}}));
    });

    it("uploads one layer when isArray is false", () => {
        for (const numLayers of [0, 1]) {
            const {device} = mockDevice();
            WebGPUTextureLoader.load(device, mockKtx({numLayers, isArray: false}));
            expect(device.createTexture.mock.calls[0][0].size.depthOrArrayLayers).toBe(1);
        }
    });

    it("uploads every face of every level for a cubemap", () => {
        const {device} = mockDevice();
        const ktx = mockKtx({numFaces: 6, numLevels: 2, isCubemap: true});
        WebGPUTextureLoader.load(device, ktx);

        expect(device.createTexture.mock.calls[0][0].size).toEqual({width: 8, height: 8, depthOrArrayLayers: 6});
        expect(device.createTexture.mock.calls[0][0].textureBindingViewDimension).toBe("cube");
        expect(device.queue.writeTexture).toHaveBeenCalledTimes(12);
        expect(ktx.getImage).toHaveBeenCalledWith(1, 0, 5);
        expect(device.queue.writeTexture.mock.calls[11][0]).toEqual(expect.objectContaining({mipLevel: 1, origin: {x: 0, y: 0, z: 5}}));
    });

    it("throws when the texture is a cubemap array", () => {
        const {device} = mockDevice();
        const ktx = mockKtx({numFaces: 6, numLayers: 2, isArray: true, isCubemap: true, numLevels: 1});
        expect(() => WebGPUTextureLoader.load(device, ktx)).toThrow("WebGPUTextureLoader: cubemap arrays are not supported.");
    });
});
