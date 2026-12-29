# Getting started

## Install

```sh
npm install ris-ktx2
```

## Initialize

`Ktx2Factory` loads the `ris_ktx2` WebAssembly module. Wait for `initializeAsync` before you load or create textures.

```ts
import { Ktx2Factory } from "ris-ktx2";

const factory = new Ktx2Factory();
await factory.initializeAsync();
```

By default `ris_ktx2.wasm` is loaded from next to the package's module, which Vite, webpack and Rollup handle. If your bundler or host cannot do that, pass a URL or the bytes:

```ts
import wasmUrl from "ris-ktx2/ris_ktx2.wasm?url"; // Vite; or any URL string

await factory.initializeAsync({ wasmUrl });
// or: await factory.initializeAsync({ wasmBinary: bytes });
```

For multi-threaded Basis and ASTC encoding, load the multi-threaded build (`ris_ktx2_mt.wasm`):

```ts
await factory.initializeAsync({ threaded: true });
```

It needs `SharedArrayBuffer`, so the page must send the `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers.

To upload with `glUpload` or `gpuUpload`, pass the WebGL context or WebGPU device here. See [Uploading to WebGL and WebGPU](uploading-to-webgl-and-webgpu.md).

## Load a .ktx2 file

```ts
import { KtxErrorCode, KtxTranscodeFlags, KtxTranscodeFormat } from "ris-ktx2";

const texture = await factory.loadAsync("/textures/example.ktx2");
console.log(texture.baseWidth, texture.baseHeight, texture.numLevels);

// Basis Universal (ETC1S/UASTC) data must be transcoded before it can be read.
if (texture.needsTranscoding) {
    const result = texture.transcodeBasis(KtxTranscodeFormat.RGBA32, KtxTranscodeFlags.None);
    if (result !== KtxErrorCode.Success) {
        throw new Error(`Transcode failed: ${KtxErrorCode[result]}`);
    }
}

// getImage returns a view into WebAssembly memory. Copy it to keep it.
const pixels = texture.getImage(0, 0, 0).slice();

// Textures live in WebAssembly memory and are not garbage collected.
texture.delete();
```

`loadAsync` also accepts a `File`. If you already have the bytes, use `factory.createFromBuffer(bytes)`.

## Key/value metadata

```ts
const orientation = texture.kvData["KTXorientation"];
const writer = texture.findKeyValue("KTXwriter");      // live lookup

texture.addKVPairString("MyApp.author", "me");
texture.deleteKVPair("MyApp.author");
```

`kvData` is updated by `addKVPairString`, `addKVPairByte`, and `deleteKVPair`.
