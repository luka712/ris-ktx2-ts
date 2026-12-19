// Converts a PNG to the packed WebGL2 formats and draws each result with glUpload.
import {
    type IKtx2Texture,
    Ktx2Factory,
    KtxErrorCode,
    VkFormat,
} from "ris-ktx2";
import {loadPixels} from "./image";
import {createDrawProgram, createGl, drawTexture, maxChannelError} from "./gl";
import {glTargetName, kb, setText, setTexInfo} from "./ui";

function check(code: KtxErrorCode, what: string): void {
    if (code !== KtxErrorCode.SUCCESS) throw new Error(`${what} failed: ${KtxErrorCode[code]}`);
}

function expand4(value: number): number {
    return (value << 4) | value;
}

function expand5(value: number): number {
    return (value << 3) | (value >> 2);
}

function expand6(value: number): number {
    return (value << 2) | (value >> 4);
}

/** CPU reconstruction of the packed pixels, expanded back to 8-bit channels. */
function unpack(data: Uint8ClampedArray, format: VkFormat): Uint8ClampedArray {
    const out = new Uint8ClampedArray(data.length);
    for (let i = 0, j = 0; i < data.length; i += 4, j += 2) {
        if (format === VkFormat.R4G4B4A4_UNORM_PACK16) {
            const word = data[i] >> 4 << 12 | data[i + 1] >> 4 << 8 | data[i + 2] >> 4 << 4 | data[i + 3] >> 4;
            out[i] = expand4(word >> 12);
            out[i + 1] = expand4((word >> 8) & 0xf);
            out[i + 2] = expand4((word >> 4) & 0xf);
            out[i + 3] = expand4(word & 0xf);
        } else if (format === VkFormat.R5G6B5_UNORM_PACK16) {
            const word = data[i] >> 3 << 11 | data[i + 1] >> 2 << 5 | data[i + 2] >> 3;
            out[i] = expand5(word >> 11);
            out[i + 1] = expand6((word >> 5) & 0x3f);
            out[i + 2] = expand5(word & 0x1f);
            out[i + 3] = 255;
        } else {
            const word = data[i] >> 3 << 11 | data[i + 1] >> 3 << 6 | data[i + 2] >> 3 << 1 | data[i + 3] >> 7;
            out[i] = expand5(word >> 11);
            out[i + 1] = expand5((word >> 6) & 0x1f);
            out[i + 2] = expand5((word >> 1) & 0x1f);
            out[i + 3] = (word & 1) ? 255 : 0;
        }
    }
    return out;
}

const pixels = await loadPixels("/test-pattern.png", "#original");
const factory = new Ktx2Factory();
await factory.initializeAsync();

const formats = [
    {id: "rgba4444", name: "RGBA4", format: VkFormat.R4G4B4A4_UNORM_PACK16, compareAlpha: true, maxError: 17},
    {id: "rgb565", name: "RGB565", format: VkFormat.R5G6B5_UNORM_PACK16, compareAlpha: false, maxError: 9},
    {id: "rgb5a1", name: "RGB5_A1", format: VkFormat.R5G5B5A1_UNORM_PACK16, compareAlpha: true, maxError: 9},
] as const;

interface FrameDraw {
    gl: WebGL2RenderingContext;
    program: WebGLProgram;
    texture: WebGLTexture;
    ktx: IKtx2Texture;
}

const draws: FrameDraw[] = [];

for (const entry of formats) {
    const texture: IKtx2Texture = factory.create({
        baseWidth: pixels.width,
        baseHeight: pixels.height,
        vkFormat: VkFormat.R8G8B8A8_UNORM,
    });
    check(texture.setImageFromMemory(0, 0, 0, pixels.data), "setImageFromMemory");
    check(texture.convertCompact({vkFormat: entry.format}), "convertCompact");

    const gl = createGl(`#${entry.id}`, pixels.width, pixels.height);
    await factory.initializeAsync({preinitializedWebGLContext: gl});
    const result = texture.glUpload();
    if (result.error || !result.object) throw new Error(`glUpload failed: 0x${(result.error ?? 0).toString(16)}`);
    const program = createDrawProgram(gl);
    drawTexture(gl, program, result.object);

    const expected = unpack(pixels.data, entry.format);
    const error = maxChannelError(gl, expected, entry.compareAlpha);
    if (error > entry.maxError) {
        throw new Error(`${entry.name} readback differs from the packed pixels by ${error}`);
    }

    setText(`#${entry.id}-info`, `${entry.name}: ${kb(texture.dataSize)}, max channel error ${error}.`);
    setTexInfo(`#${entry.id}-tex-info`, {
        type: `2D, ${pixels.width}x${pixels.height}`,
        encode: `${VkFormat[entry.format]}, ${kb(texture.dataSize)}`,
        transcode: "none",
        upload: `glUpload, ${glTargetName(result.target)}`,
    });
    draws.push({gl, program, texture: result.object, ktx: texture});
}

setText("#info", `${pixels.width}x${pixels.height} RGBA converted to RGBA4, RGB565, and RGB5_A1.`);

function frame(): void {
    for (const draw of draws) {
        drawTexture(draw.gl, draw.program, draw.texture);
    }
    requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
