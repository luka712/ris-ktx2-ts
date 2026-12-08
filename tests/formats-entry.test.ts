import {describe, it, expect} from "vitest";
import * as formats from "../src/formats";
import * as index from "../src/index";

describe("ris-ktx2/formats", () => {
    it("exports the WASM-free API", () => {
        expect(formats.TextureFormatInfo.fromVkFormat(formats.VkFormat.R8G8B8A8_UNORM)).toBeDefined();
        expect(formats.KtxTranscodeFormat.BC7_RGBA).toBeDefined();
    });

    it("does not export the libktx-backed factory", () => {
        expect("Ktx2Factory" in formats).toBe(false);
    });

    it("exports nothing that the main entry lacks", () => {
        for (const name of Object.keys(formats)) {
            expect(index).toHaveProperty(name);
        }
    });
});
