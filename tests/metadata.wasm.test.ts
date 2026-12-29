import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import {afterEach, beforeAll, describe, expect, it, vi} from "vitest";
import {
    Ktx2Factory,
    KtxCreateStorage,
    KtxDFModel,
    KtxDFPrimaries,
    KtxDFTransfer,
    KtxErrorCode,
    KtxTranscodeFlags,
    KtxTranscodeFormat,
    VkFormat,
    type Ktx2Texture,
    type KtxTextureCreateInfo,
} from "../src";
import type {RisKtx2Module, Ktx2Texture as RisKtx2Texture} from "../ris_ktx2.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function loadLibKtx(): Promise<RisKtx2Module> {
    const bytes = readFileSync(resolve(root, "ris_ktx2.wasm"));
    // @ts-ignore plain ES module glue
    const {default: createRisKtx2Module} = await import("../ris_ktx2.mjs");
    return createRisKtx2Module({
        instantiateWasm: (imports: WebAssembly.Imports, successCallback: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void) => {
            void WebAssembly.instantiate(bytes as BufferSource, imports).then((output) => successCallback(output.instance, output.module));
            return {};
        },
    });
}

function animData(duration: number, timescale: number, loopcount: number): Uint8Array {
    const bytes = new Uint8Array(12);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, duration, true);
    view.setUint32(4, timescale, true);
    view.setUint32(8, loopcount, true);
    return bytes;
}

function video(texture: Ktx2Texture) {
    return [texture.isVideo, texture.duration, texture.timescale, texture.loopcount];
}

function native(texture: Ktx2Texture): RisKtx2Texture {
    return (texture as unknown as {ktxTexture: RisKtx2Texture}).ktxTexture;
}

describe("texture metadata and data with the real ris_ktx2 wasm", () => {
    const factory = new Ktx2Factory();
    let lib: RisKtx2Module;
    const textures: Ktx2Texture[] = [];

    beforeAll(async () => {
        lib = await loadLibKtx();
        (Ktx2Factory as unknown as {ktxLib?: unknown}).ktxLib = lib;
    });

    afterEach(() => {
        vi.restoreAllMocks();
        for (const texture of textures.splice(0)) {
            texture.delete();
        }
    });

    function track(texture: Ktx2Texture): Ktx2Texture {
        textures.push(texture);
        return texture;
    }

    function create(info: Partial<KtxTextureCreateInfo> = {}): Ktx2Texture {
        const texture = track(factory.create({baseWidth: 8, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM, ...info}));
        const layers = texture.isArray ? texture.numLayers : 1;
        for (let layer = 0; layer < layers; layer++) {
            expect(texture.setImageFromMemory(0, layer, 0, new Uint8Array(texture.getImageSize(0)).fill(255))).toBe(KtxErrorCode.Success);
        }
        return texture;
    }

    function reload(texture: Ktx2Texture): Ktx2Texture {
        return track(factory.createFromBuffer((texture.writeToMemory() as Uint8Array).slice()));
    }

    it("sets the transfer function and primaries and keeps oetf, primaries and dfd in sync", () => {
        const texture = reload(create());
        const original = texture.dfd;
        const copy = track(texture.createCopy());
        const n = native(texture);
        const transfer = vi.fn(n.setTransferFunction.bind(n));
        const primaries = vi.fn(n.setPrimaries.bind(n));
        n.setTransferFunction = transfer;
        n.setPrimaries = primaries;

        expect(texture.setOetf(KtxDFTransfer.ITU)).toBe(KtxErrorCode.Success);
        expect(texture.setPrimaries(KtxDFPrimaries.DISPLAYP3)).toBe(KtxErrorCode.Success);
        expect(transfer).toHaveBeenCalledTimes(1);
        expect(transfer.mock.calls[0][0]).toBe(lib.TransferFunction.Itu);
        expect(primaries).toHaveBeenCalledTimes(1);
        expect(primaries.mock.calls[0][0]).toBe(lib.Primaries.DisplayP3);

        expect(texture.oetf).toBe(KtxDFTransfer.ITU);
        expect(texture.primaries).toBe(KtxDFPrimaries.DISPLAYP3);
        expect((texture.dfd[3] >>> 16) & 0xff).toBe(KtxDFTransfer.ITU);
        expect((texture.dfd[3] >>> 8) & 0xff).toBe(KtxDFPrimaries.DISPLAYP3);
        expect(texture.vkFormat).toBe(VkFormat.R8G8B8A8_UNORM);

        expect(copy.oetf).toBe(KtxDFTransfer.LINEAR);
        expect(copy.primaries).toBe(KtxDFPrimaries.BT709);
        expect(copy.dfd).toEqual(original);

        const loaded = reload(texture);
        expect(loaded.oetf).toBe(KtxDFTransfer.ITU);
        expect(loaded.primaries).toBe(KtxDFPrimaries.DISPLAYP3);
        expect(texture.dfd).toEqual(loaded.dfd);

        const after = track(texture.createCopy());
        expect(after.dfd).toEqual(texture.dfd);
    });

    it("accepts every public transfer function and primaries value", () => {
        const texture = reload(create());
        for (let value = KtxDFTransfer.UNSPECIFIED; value <= KtxDFTransfer.ADOBERGB; value++) {
            const error = texture.setOetf(value);
            if (value === KtxDFTransfer.SRGB) {
                expect(error).toBe(KtxErrorCode.InvalidOperation);
            } else {
                expect(error).toBe(KtxErrorCode.Success);
                expect(texture.oetf).toBe(value);
                expect(reload(texture).oetf).toBe(value);
            }
        }
        for (const value of [
            KtxDFPrimaries.UNSPECIFIED, KtxDFPrimaries.BT709, KtxDFPrimaries.BT601_EBU,
            KtxDFPrimaries.BT601_SMPTE, KtxDFPrimaries.BT2020, KtxDFPrimaries.CIEXYZ,
            KtxDFPrimaries.ACES, KtxDFPrimaries.ACESCC, KtxDFPrimaries.NTSC1953,
            KtxDFPrimaries.PAL525, KtxDFPrimaries.DISPLAYP3, KtxDFPrimaries.ADOBERGB,
        ]) {
            expect(texture.setPrimaries(value)).toBe(KtxErrorCode.Success);
            expect(texture.primaries).toBe(value);
            expect((texture.dfd[3] >>> 8) & 0xff).toBe(value);
        }
    });

    it("updates dfd of a created texture and returns errors without changing it", () => {
        const texture = create();
        expect(texture.dfd.length).toBe(0);
        expect(texture.setPrimaries(KtxDFPrimaries.BT2020)).toBe(KtxErrorCode.Success);
        expect(texture.dfd).toEqual(reload(texture).dfd);
        const dfd = texture.dfd;

        // RGBA8 UNORM cannot be marked as sRGB.
        expect(texture.setOetf(KtxDFTransfer.SRGB)).toBe(KtxErrorCode.InvalidOperation);
        expect(texture.oetf).toBe(KtxDFTransfer.LINEAR);

        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        expect(texture.setOetf(200 as KtxDFTransfer)).toBe(KtxErrorCode.InvalidValue);
        expect(texture.setPrimaries(200 as KtxDFPrimaries)).toBe(KtxErrorCode.InvalidValue);
        expect(error).toHaveBeenCalledTimes(2);
        expect(texture.dfd).toBe(dfd);
        expect(texture.primaries).toBe(KtxDFPrimaries.BT2020);

        const srgb = create({vkFormat: VkFormat.R8G8B8A8_SRGB});
        expect(srgb.setOetf(KtxDFTransfer.SRGB)).toBe(KtxErrorCode.Success);
        expect(srgb.oetf).toBe(KtxDFTransfer.SRGB);
    });

    it("reports default orientations and reflects KTXorientation edits and copies", () => {
        const one = create({baseWidth: 8, baseHeight: 1, numDimensions: 1});
        const three = track(factory.create({baseWidth: 2, baseHeight: 2, baseDepth: 2, numDimensions: 3, vkFormat: VkFormat.R8G8B8A8_UNORM}));
        expect(one.orientation).toBe("r");
        expect(three.orientation).toBe("rdo");

        const texture = create();
        expect(texture.orientation).toBe("rd");
        expect(texture.addKVPairString("KTXorientation", "lu")).toBe(KtxErrorCode.Success);
        expect(texture.orientation).toBe("lu");

        const copy = track(texture.createCopy());
        const loaded = reload(texture);
        expect(copy.orientation).toBe("lu");
        expect(loaded.orientation).toBe("lu");

        expect(loaded.addKVPairByte("KTXorientation", Uint8Array.from([0x72, 0x75, 0]))).toBe(KtxErrorCode.Success);
        expect(loaded.orientation).toBe("ru");
        // libktx keeps both values when the same key is added twice.
        loaded.deleteKVPair("KTXorientation");
        expect(loaded.orientation).toBe("lu");
        loaded.deleteKVPair("KTXorientation");
        expect(loaded.orientation).toBe("rd");
        expect(copy.orientation).toBe("lu");

        texture.deleteKVPair("KTXorientation");
        expect(texture.orientation).toBe("rd");
    });

    it("reads video info from KTXanimData and reflects edits and copies", () => {
        const texture = create({isArray: true, numLayers: 2});
        expect(video(texture)).toEqual([false, 0, 0, 0]);

        expect(texture.addKVPairByte("KTXanimData", animData(1, 30, 2))).toBe(KtxErrorCode.Success);
        expect(video(texture)).toEqual([true, 1, 30, 2]);

        const copy = track(texture.createCopy());
        const loaded = reload(texture);
        expect(video(copy)).toEqual([true, 1, 30, 2]);
        expect(video(loaded)).toEqual([true, 1, 30, 2]);

        loaded.addKVPairByte("KTXanimData", animData(100, 1000, 0));
        expect(video(loaded)).toEqual([true, 100, 1000, 0]);
        copy.deleteKVPair("KTXanimData");
        expect(video(copy)).toEqual([false, 0, 0, 0]);
        expect(video(texture)).toEqual([true, 1, 30, 2]);
        expect(video(reload(copy))).toEqual([false, 0, 0, 0]);

        const flat = create();
        flat.addKVPairByte("KTXanimData", animData(1, 30, 2));
        expect(video(flat)).toEqual([false, 0, 0, 0]);
    });

    it("reports generateMipmaps for created, loaded and copied textures", () => {
        const texture = create({generateMipmaps: true});
        expect(texture.generateMipmaps).toBe(true);
        expect(reload(texture).generateMipmaps).toBe(true);
        expect(track(texture.createCopy()).generateMipmaps).toBe(true);
        const plain = create();
        expect(plain.generateMipmaps).toBe(false);
        expect(reload(plain).generateMipmaps).toBe(false);
    });

    it("returns whole data and component sizes and keeps them fresh after compression and transcoding", () => {
        const texture = create();
        const pixels = new Uint8Array(8 * 8 * 4).map((_, i) => i);
        texture.setImageFromMemory(0, 0, 0, pixels);

        const data = texture.getData();
        expect(data).toEqual(pixels);
        data[0] = 99;
        expect(texture.getData()[0]).toBe(0);
        expect([texture.dataSizeUncompressed, texture.elementSize, texture.componentSize]).toEqual([256, 4, 1]);

        expect(texture.compressBasis({uastc: true})).toBe(KtxErrorCode.Success);
        expect(texture.getData().length).toBe(texture.dataSize);
        expect(texture.dataSizeUncompressed).toBe(texture.dataSize);
        expect(texture.colorModel).toBe(KtxDFModel.UASTC);
        expect(texture.elementSize).toBe(16);
        expect(texture.componentSize).toBe(native(texture).getComponentInfo()?.componentSize ?? 0);

        expect(texture.transcodeBasis(KtxTranscodeFormat.BC7_RGBA, KtxTranscodeFlags.None)).toBe(KtxErrorCode.Success);
        expect([texture.dataSizeUncompressed, texture.elementSize, texture.componentSize]).toEqual([64, 16, 16]);
        expect(texture.getData().length).toBe(64);

        const rgba = create();
        expect(rgba.compressBasis({uastc: true})).toBe(KtxErrorCode.Success);
        expect(rgba.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.None)).toBe(KtxErrorCode.Success);
        expect([rgba.dataSizeUncompressed, rgba.elementSize, rgba.componentSize]).toEqual([256, 4, 1]);
        expect(rgba.getData().length).toBe(256);

        const half = track(factory.create({baseWidth: 2, baseHeight: 2, vkFormat: VkFormat.R16G16B16A16_SFLOAT}));
        expect([half.elementSize, half.componentSize]).toEqual([8, 2]);
    });

    it("returns the supercompressed buffer and keeps compact texture metadata", () => {
        const packed = create({isArray: true, numLayers: 2});
        packed.addKVPairString("KTXorientation", "lu");
        packed.addKVPairByte("KTXanimData", animData(2, 24, 1));
        expect(packed.getData().length).toBe(512);

        expect(packed.convertCompact({vkFormat: VkFormat.R5G6B5_UNORM_PACK16})).toBe(KtxErrorCode.Success);
        const uncompressed = packed.getData();
        expect(uncompressed.length).toBe(256);
        expect([packed.elementSize, packed.dataSize, packed.componentSize, packed.typeSize]).toEqual([2, 256, 0, 2]);
        expect(packed.orientation).toBe("lu");
        expect(video(packed)).toEqual([true, 2, 24, 1]);

        expect(packed.deflateZstd(1)).toBe(KtxErrorCode.Success);
        expect(packed.dataSizeUncompressed).toBe(256);
        expect(packed.getData()).toEqual(native(packed).getData());
        expect(packed.getData().length).toBe(packed.dataSize);
        expect(packed.dataSize).not.toBe(packed.dataSizeUncompressed);

        const loaded = reload(packed);
        expect(loaded.getData()).toEqual(uncompressed);
        expect(loaded.dataSizeUncompressed).toBe(256);

        const empty = track(factory.create({baseWidth: 8, baseHeight: 8, vkFormat: VkFormat.R8G8B8A8_UNORM}, KtxCreateStorage.NoStorage));
        expect(empty.getData().length).toBe(0);
    });

    it("returns 0 for componentSize when libktx reports no component information", () => {
        const texture = create();
        native(texture).getComponentInfo = () => null;
        expect(texture.componentSize).toBe(0);
    });
});
