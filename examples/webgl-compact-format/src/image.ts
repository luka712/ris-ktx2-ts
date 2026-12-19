// Loads a PNG and draws it to a 2D canvas.
export interface Pixels {
    width: number;
    height: number;
    data: Uint8ClampedArray; // RGBA, 8-bit sRGB
}

export async function loadPixels(url: string, canvasSelector: string): Promise<Pixels> {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.querySelector<HTMLCanvasElement>(canvasSelector)!;
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return {width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data};
}
