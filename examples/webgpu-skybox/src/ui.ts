// Formats a byte count as kilobytes for display.
export const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

// Sets the text of an element, for example a canvas caption.
export function setText(selector: string, text: string): void {
    document.querySelector(selector)!.textContent = text;
}

/** Values shown in the corner info box on each example canvas. */
export interface TexInfo {
    /** Texture type and size, for example `2D, 512x512` or `3D, 128x128x113`. */
    type: string;
    /** What the example encoded to, for example `Basis UASTC, 24.1 KB`. */
    encode: string;
    /** Transcode target chosen at runtime, or `none`. */
    transcode: string;
    /** Upload path, for example `glUpload, TEXTURE_2D` or `gpuUpload, 3d, bc7-rgba-unorm`. */
    upload: string;
}

// Fills the corner info box with type, encode, transcode, and upload details.
export function setTexInfo(selector: string, info: TexInfo): void {
    const el = document.querySelector(selector)!;
    el.replaceChildren();
    for (const [label, value] of [
        ["Type", info.type],
        ["Encode", info.encode],
        ["Transcode", info.transcode],
        ["Upload", info.upload],
    ] as const) {
        const row = document.createElement("div");
        row.className = "row";
        const name = document.createElement("span");
        name.className = "label";
        name.textContent = label;
        const text = document.createElement("span");
        text.textContent = value;
        row.append(name, text);
        el.append(row);
    }
}

// WebGL texture target name from the glUpload result, for the info box.
export function glTargetName(target: number): string {
    switch (target) {
        case 0x0DE1: return "TEXTURE_2D";
        case 0x806F: return "TEXTURE_3D";
        case 0x8513: return "TEXTURE_CUBE_MAP";
        case 0x8C1A: return "TEXTURE_2D_ARRAY";
        case 0x9009: return "TEXTURE_CUBE_MAP_ARRAY";
        default: return `0x${target.toString(16)}`;
    }
}
