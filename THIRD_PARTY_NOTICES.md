# Third-party notices

The `ris-ktx2` TypeScript source is written for this repository and distributed under the MIT License (see `LICENSE`). Copyright (c) 2026 Luka Erkapic.

This package ships the Khronos libktx WebAssembly build (`libktx.js` and `libktx.wasm`), compiled from [KTX-Software](https://github.com/KhronosGroup/KTX-Software) `v4.4.2` with Emscripten 4.0.2 by `scripts/build-libktx.sh`. The KTX-Software source is unmodified; the build adds the link flag `-sDYNAMIC_EXECUTION=0`, which keeps the JavaScript glue from using `new Function`. Both files are redistributed at the package root. The built `dist/` bundle includes the glue (as a JavaScript chunk) and `libktx.wasm` (as a separate file, `dist/libktx.wasm`). The Apache License 2.0 text is included at `LICENSES/Apache-2.0.txt`.

The names and numeric values of `KtxTranscodeFormat`, `KtxTranscodeFlags`, `KtxUastcFlags`, `KtxCreateStorage`, and `KtxErrorCode`, and the field names of `IKtxBasisParams`, follow the public libktx API.

## Khronos KTX-Software / libktx

Copyright 2010-2024 The Khronos Group Inc. and contributors.

SPDX-License-Identifier: Apache-2.0

`libktx.js` and `libktx.wasm` are the Emscripten/WebAssembly build of libktx, built from the `v4.4.2` tag:

https://github.com/KhronosGroup/KTX-Software

Upstream license overview (v4.4.2): https://github.com/KhronosGroup/KTX-Software/blob/v4.4.2/LICENSE.md

KTX-Software bundles other projects, including basis_universal. Those C/C++ sources are not redistributed as source in this package; they are compiled into the shipped WebAssembly binary.

## Basis Universal

Copyright Binomial LLC.

SPDX-License-Identifier: Apache-2.0

UASTC and ETC1S codecs used by libktx originate in the Basis Universal project:

https://github.com/BinomialLLC/basis_universal

## Vulkan `VkFormat`

Copyright 2015-2026 The Khronos Group Inc.

SPDX-License-Identifier: Apache-2.0 OR MIT

`VkFormat` enumerator names and numeric values in this package match the Vulkan `VkFormat` enumeration in Vulkan-Headers:

https://github.com/KhronosGroup/Vulkan-Headers

Vulkan-Headers are dual-licensed Apache-2.0 OR MIT. This package is distributed under the MIT License.

## Development dependencies

`vite` (MIT), `vite-plugin-dts` (MIT), `vitest` (MIT), `typedoc` (MIT), and `@typescript/typescript6` (Apache-2.0) are used to build, test, and document this package. They are not shipped in the published package. Their licenses are recorded in `package-lock.json`.
