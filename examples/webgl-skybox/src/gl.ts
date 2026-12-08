// WebGL2 helpers for the skybox example: context, cubemap upload checks, and drawing.

const VERTEX_SHADER = `#version 300 es
    uniform mat4 inverseViewProjection;
    out vec3 dir;
    void main() {
        vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
        vec4 ndc = vec4(p * 2.0 - 1.0, 1.0, 1.0);
        gl_Position = ndc;
        vec4 world = inverseViewProjection * ndc;
        dir = world.xyz / world.w;
    }`;

const FRAGMENT_SHADER = `#version 300 es
    precision mediump float;
    precision mediump samplerCube;
    uniform samplerCube skybox;
    in vec3 dir;
    out vec4 color;
    void main() { color = texture(skybox, dir); }`;

export function createGl(selector: string, width: number, height: number): WebGL2RenderingContext {
    const canvas = document.querySelector<HTMLCanvasElement>(selector)!;
    canvas.width = width;
    canvas.height = height;
    const gl = canvas.getContext("webgl2");
    if (!gl) throw new Error("WebGL2 is not available");
    return gl;
}

export const hasBc7 = (gl: WebGL2RenderingContext) => !!gl.getExtension("EXT_texture_compression_bptc");
export const hasAstc = (gl: WebGL2RenderingContext) => !!gl.getExtension("WEBGL_compressed_texture_astc");
export const hasEtc2 = (gl: WebGL2RenderingContext) => !!gl.getExtension("WEBGL_compressed_texture_etc");

// Draws a cubemap as a skybox. yaw=0, pitch=0 looks along -Z; drag updates the angles.
export function drawSkybox(gl: WebGL2RenderingContext, texture: WebGLTexture, yaw: number, pitch: number): void {
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture);
    // One mip level: use a non-mipmap filter so the texture is complete.
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);

    const program = getProgram(gl);
    gl.useProgram(program);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, "inverseViewProjection"), false, inverseViewProjection(gl.canvas.width / gl.canvas.height, yaw, pitch));
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function getProgram(gl: WebGL2RenderingContext): WebGLProgram {
    const key = "_skyboxProgram" as const;
    const cached = (gl as WebGL2RenderingContext & {[key]?: WebGLProgram})[key];
    if (cached) return cached;
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    (gl as WebGL2RenderingContext & {[key]?: WebGLProgram})[key] = program;
    return program;
}

// inverse(projection * view), with the camera at the origin.
function inverseViewProjection(aspect: number, yaw: number, pitch: number): Float32Array {
    return multiply(invertView(yaw, pitch), invertPerspective(perspective(Math.PI / 3, aspect, 0.1, 10)));
}

function perspective(fovy: number, aspect: number, near: number, far: number): Float32Array {
    const f = 1 / Math.tan(fovy / 2);
    const nf = 1 / (near - far);
    const out = new Float32Array(16);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
}

function invertPerspective(projection: Float32Array): Float32Array {
    const out = new Float32Array(16);
    out[0] = 1 / projection[0];
    out[5] = 1 / projection[5];
    out[11] = 1 / projection[14];
    out[14] = -1;
    out[15] = projection[10] / projection[14];
    return out;
}

// Inverse of a rotation-only view: yaw then pitch, yaw=0 looks along -Z.
function invertView(yaw: number, pitch: number): Float32Array {
    const cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw);
    const cosPitch = Math.cos(pitch), sinPitch = Math.sin(pitch);
    const forwardX = sinYaw * cosPitch;
    const forwardY = sinPitch;
    const forwardZ = -cosYaw * cosPitch;
    let rightX = -forwardZ, rightY = 0, rightZ = forwardX;
    const rightLength = Math.hypot(rightX, rightY, rightZ);
    rightX /= rightLength;
    rightY /= rightLength;
    rightZ /= rightLength;
    const upX = rightY * forwardZ - rightZ * forwardY;
    const upY = rightZ * forwardX - rightX * forwardZ;
    const upZ = rightX * forwardY - rightY * forwardX;
    // View is a rotation, so its inverse is the transpose of the 3x3.
    const out = new Float32Array(16);
    out[0] = rightX;
    out[1] = rightY;
    out[2] = rightZ;
    out[4] = upX;
    out[5] = upY;
    out[6] = upZ;
    out[8] = -forwardX;
    out[9] = -forwardY;
    out[10] = -forwardZ;
    out[15] = 1;
    return out;
}

function multiply(a: Float32Array, b: Float32Array): Float32Array {
    const out = new Float32Array(16);
    for (let column = 0; column < 4; column++) {
        for (let row = 0; row < 4; row++) {
            out[column * 4 + row] =
                a[row] * b[column * 4] +
                a[row + 4] * b[column * 4 + 1] +
                a[row + 8] * b[column * 4 + 2] +
                a[row + 12] * b[column * 4 + 3];
        }
    }
    return out;
}
