// Formats a byte count as kilobytes for display.
export const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

export function setText(selector: string, text: string): void {
    document.querySelector(selector)!.textContent = text;
}

export interface TexInfo {
    type: string;
    encode: string;
    transcode: string;
    upload: string;
}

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

export function glTargetName(target: number): string {
    switch (target) {
        case 0x0DE1: return "TEXTURE_2D";
        default: return `0x${target.toString(16)}`;
    }
}
