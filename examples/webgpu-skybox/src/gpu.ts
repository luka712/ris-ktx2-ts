// WebGPU helpers for the skybox example: device creation, camera, and drawing.

const SHADER = /* wgsl */ `
    struct VertexOut {
        @builtin(position) position: vec4f,
        @location(0) dir: vec3f,
    }

    @group(0) @binding(0) var skySampler: sampler;
    @group(0) @binding(1) var skybox: texture_cube<f32>;
    @group(0) @binding(2) var<uniform> inverseViewProjection: mat4x4f;

    @vertex fn vs(@builtin(vertex_index) i: u32) -> VertexOut {
        let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
        let ndc = vec4f(p * 2.0 - 1.0, 1.0, 1.0);
        var out: VertexOut;
        out.position = ndc;
        let world = inverseViewProjection * ndc;
        out.dir = world.xyz / world.w;
        return out;
    }

    // The canvas expects premultiplied alpha; the texture is straight alpha.
    @fragment fn fs(in: VertexOut) -> @location(0) vec4f {
        let color = textureSample(skybox, skySampler, in.dir);
        return vec4f(color.rgb * color.a, color.a);
    }`;

// Requests a device with the texture compression features this adapter has.
export async function requestDevice(): Promise<GPUDevice> {
    const adapter = (await navigator.gpu.requestAdapter())!;
    const features = (["texture-compression-bc", "texture-compression-astc", "texture-compression-etc2"] as const)
        .filter(f => adapter.features.has(f));
    return adapter.requestDevice({requiredFeatures: features});
}

// Prepares the canvas and returns a function that redraws the skybox for a camera pose.
// yaw=0, pitch=0 looks along -Z; drag updates the angles.
export function createSkyboxDrawer(device: GPUDevice, selector: string, texture: GPUTexture): (yaw: number, pitch: number) => void {
    const canvas = document.querySelector<HTMLCanvasElement>(selector)!;
    canvas.width = 960;
    canvas.height = 540;
    const context = canvas.getContext("webgpu")!;
    const format = navigator.gpu.getPreferredCanvasFormat();
    // The default "opaque" mode ignores alpha.
    context.configure({device, format, alphaMode: "premultiplied"});

    const module = device.createShaderModule({code: SHADER});
    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {module},
        fragment: {module, targets: [{format}]},
    });
    const uniform = device.createBuffer({
        size: 64,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            {binding: 0, resource: device.createSampler({magFilter: "linear", minFilter: "linear"})},
            {binding: 1, resource: texture.createView({dimension: "cube"})},
            {binding: 2, resource: {buffer: uniform}},
        ],
    });

    return (yaw, pitch) => {
        device.queue.writeBuffer(uniform, 0, inverseViewProjection(canvas.width / canvas.height, yaw, pitch));
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
            colorAttachments: [{
                view: context.getCurrentTexture().createView(),
                loadOp: "clear",
                storeOp: "store",
            }],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.draw(3);
        pass.end();
        device.queue.submit([encoder.finish()]);
    };
}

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
