// Loads the six cubemap faces from /public, in KTX / OpenGL order:
// +X, -X, +Y, -Y, +Z, -Z. Pads each face to a multiple of 4 so BC7 and
// ASTC 4x4 transcode targets stay valid.
export interface CubePixels {
    width: number;
    height: number;
    faces: Uint8ClampedArray[]; // RGBA, 8-bit sRGB, one face each
}

const FACE_URLS = ["/px.jpg", "/nx.jpg", "/py.jpg", "/ny.jpg", "/pz.jpg", "/nz.jpg"];

export async function loadCubeFaces(): Promise<CubePixels> {
    const images = await Promise.all(FACE_URLS.map(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
    }));

    // Downscale to 512 so UASTC encoding stays quick in the browser.
    const width = 512;
    const height = 512;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d")!;
    const faces = images.map((image) => {
        context.drawImage(image, 0, 0, width, height);
        return context.getImageData(0, 0, width, height).data;
    });
    return {width, height, faces};
}
