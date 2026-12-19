// WebGL2 helpers: context creation, drawing, and a framebuffer readback check.

const VERTEX_SHADER = `#version 300 es
    out vec2 uv;
    void main() {
        vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
        uv = vec2(p.x, 1.0 - p.y);
        gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
    }`;

const FRAGMENT_SHADER = `#version 300 es
    precision mediump float;
    uniform sampler2D image;
    in vec2 uv;
    out vec4 color;
    void main() { color = texture(image, uv); }`;

export function createGl(selector: string, width: number, height: number): WebGL2RenderingContext {
    const canvas = document.querySelector<HTMLCanvasElement>(selector)!;
    canvas.width = width;
    canvas.height = height;
    const gl = canvas.getContext("webgl2", {preserveDrawingBuffer: true});
    if (!gl) throw new Error("WebGL2 is not available");
    return gl;
}

/** Compiles the fullscreen textured-quad program used by {@link drawTexture}. */
export function createDrawProgram(gl: WebGL2RenderingContext): WebGLProgram {
    return createProgram(gl, FRAGMENT_SHADER);
}

export function drawTexture(gl: WebGL2RenderingContext, program: WebGLProgram, texture: WebGLTexture): void {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // Nearest filtering keeps the readback equal to the uploaded texels.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    gl.useProgram(program);
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Reads the drawn canvas and returns the largest per-channel difference from `expected`. */
export function maxChannelError(gl: WebGL2RenderingContext, expected: Uint8ClampedArray, compareAlpha: boolean): number {
    const pixels = new Uint8Array(expected.length);
    gl.readPixels(0, 0, gl.canvas.width, gl.canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    // readPixels is bottom-up; the shader flips V so canvas row 0 is the image top.
    const width = gl.canvas.width;
    const height = gl.canvas.height;
    let maxError = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const src = ((height - 1 - y) * width + x) * 4;
            const dst = (y * width + x) * 4;
            maxError = Math.max(maxError, Math.abs(pixels[dst] - expected[src]));
            maxError = Math.max(maxError, Math.abs(pixels[dst + 1] - expected[src + 1]));
            maxError = Math.max(maxError, Math.abs(pixels[dst + 2] - expected[src + 2]));
            if (compareAlpha) {
                maxError = Math.max(maxError, Math.abs(pixels[dst + 3] - expected[src + 3]));
            }
        }
    }
    return maxError;
}

function createProgram(gl: WebGL2RenderingContext, fragmentShader: string): WebGLProgram {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, fragmentShader]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return program;
}
