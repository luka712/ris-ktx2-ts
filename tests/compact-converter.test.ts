import {describe, expect, it} from "vitest";
import {CompactConverter} from "../src/compact-converter";
import {VkFormat} from "../src";

describe("CompactConverter", () => {
    it("packs RGBA8 into little-endian R4G4B4A4", () => {
        const source = new Uint8Array([
            0x12, 0x34, 0x56, 0x78,
            0xff, 0x00, 0x80, 0x0f,
        ]);

        expect(Array.from(CompactConverter.convert(source, VkFormat.R4G4B4A4_UNORM_PACK16))).toEqual([
            0x57, 0x13,
            0x80, 0xf0,
        ]);
    });

    it("keeps the high nibble of each channel", () => {
        const source = new Uint8Array([0x1f, 0x2e, 0x3d, 0x4c]);
        expect(Array.from(CompactConverter.convert(source, VkFormat.R4G4B4A4_UNORM_PACK16))).toEqual([0x34, 0x12]);
    });

    it("packs RGBA8 into little-endian R5G6B5", () => {
        const source = new Uint8Array([
            0x12, 0x34, 0x56, 0x78,
            0xff, 0x00, 0x80, 0xff,
        ]);
        // 0x12>>3=2, 0x34>>2=13, 0x56>>3=10 → 0x11aa
        // 0xff>>3=31, 0, 0x80>>3=16 → 0xf810
        expect(Array.from(CompactConverter.convert(source, VkFormat.R5G6B5_UNORM_PACK16))).toEqual([
            0xaa, 0x11,
            0x10, 0xf8,
        ]);
    });

    it("packs RGBA8 into little-endian R5G5B5A1", () => {
        const source = new Uint8Array([
            0x12, 0x34, 0x56, 0x78,
            0xff, 0x00, 0x80, 0xff,
        ]);
        // 0x12>>3=2, 0x34>>3=6, 0x56>>3=10, 0x78>>7=0 → 0x1194
        // 31, 0, 16, 1 → 0xf821
        expect(Array.from(CompactConverter.convert(source, VkFormat.R5G5B5A1_UNORM_PACK16))).toEqual([
            0x94, 0x11,
            0x21, 0xf8,
        ]);
    });
});
