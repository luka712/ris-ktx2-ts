# Contributing

## Project layout

- `src/index.ts` is the package entry point. Everything public is re-exported from it.
- `src/Ktx2Factory.ts` and `src/Ktx2Texture.ts` implement `IKtx2Factory` and `IKtx2Texture` on top of libktx. `Ktx2Texture` and `Mapper` are marked `@internal`.
- `src/createKtxModuleAsync.ts` loads `libktx.wasm` and imports the `libktx.mjs` glue. It must keep working on the main thread and in a Web Worker, with no `document` or `window`.
- The other files in `src/` are the public interfaces, enumerations, and `TextureFormatInfo`.
- `tests/` holds the Vitest tests. They use a mocked libktx module and do not load the WebAssembly build.
- `libktx.js` and `libktx.wasm` are built from Khronos KTX-Software by `scripts/build-libktx.sh`. Do not edit them by hand; see [Rebuilding libktx](#rebuilding-libktx). `libktx.mjs` and `libktx.d.mts` are generated from them.

The package is browser-only. Do not import `node:*` modules from `src/`. The library build fails if a published chunk imports `node:fs`.

## Local checks

Run these before opening a pull request:

```sh
npm ci
npx tsc --noEmit -p .
npm test
npm run build
npm run smoke:no-eval
npm run docs
```

`npm run docs` writes the TypeDoc site to `docs/`, which is gitignored. `typedoc.json` treats warnings as errors and leaves out `@internal` symbols, so a broken `{@link}` fails the build. CI does not run TypeDoc. The docs workflow on `main` does.

Public symbols are documented with TSDoc. That text is the API reference, so keep it in step with the implementation.

## Rebuilding libktx

`libktx.js` and `libktx.wasm` are committed. They are the Emscripten build of Khronos [KTX-Software](https://github.com/KhronosGroup/KTX-Software) `v4.4.2`, built by us instead of taken from Khronos' release zip.

```sh
npm run build:libktx
```

This runs `scripts/build-libktx.sh`, then `npm run build:glue` to regenerate `libktx.mjs`. It needs git, cmake, ninja and an emsdk with Emscripten 4.0.2 activated. The emsdk is taken from `$EMSDK` (default `/datadisk/_KDE/emsdk`). The script clones KTX-Software into `.libktx-build/` (git-ignored), builds the `ktx_js` target and copies `libktx.js` and `libktx.wasm` to the repository root. A full build takes under a minute. Run `npm test` and `npm run smoke:no-eval` afterwards, and update `THIRD_PARTY_NOTICES.md` if the KTX-Software version changes.

### Why we build it ourselves

Khronos' prebuilt `libktx.js` links Embind with Emscripten's default `-sDYNAMIC_EXECUTION=1`. Embind then creates its binding functions with `new Function`, so every page with a Content Security Policy had to allow `'unsafe-eval'` in `script-src`. We link with `-sDYNAMIC_EXECUTION=0`:

```sh
emcmake cmake -G Ninja -S KTX-Software -B build -DCMAKE_BUILD_TYPE=Release \
  -DKTX_FEATURE_TESTS=OFF -DKTX_FEATURE_TOOLS=OFF "-DCMAKE_EXE_LINKER_FLAGS=-sDYNAMIC_EXECUTION=0"
cmake --build build --target ktx_js
```

- The glue then has no `new Function` and no `eval`. `tests/no-eval.test.ts` fails if either comes back, and `npm run smoke:no-eval` runs the built package under `node --disallow-code-generation-from-strings`.
- The wasm binary is byte-identical to a build without the flag. Embind falls back to generic (not code-generated) invokers; in a Node benchmark `getImage` took about 0.26 µs per call instead of 0.12 µs, which does not matter next to the work libktx does.
- The source is the stock KTX-Software tag. No patch is applied.
- `'wasm-unsafe-eval'` is still needed for compiling the WebAssembly.

### Why not `-sEMBIND_AOT=1`

`-sEMBIND_AOT=1` generates Embind's specialised invokers at build time, which would restore the original call speed without `eval`. It does not build on stock KTX-Software v4.4.2. `interface/js_binding/ktx_wrapper.cpp` registers five properties whose getter returns a `uint32_t` while the setter takes an enum:

- `textureCreateInfo.vkFormat`
- `astcParams.blockDimension`, `astcParams.mode` and `astcParams.qualityLevel`
- `basisParams.uastcFlags`

Emscripten's AOT type pass rejects that with `Mismatched getter and setter types are not supported.` The fix is `static_cast<EnumType>(...)` in each getter, which also makes those getters return enum objects instead of numbers (this package only uses the setters). We skipped it because the gain is negligible and it would mean carrying a source patch. If upstream KTX-Software fixes the getters, AOT can be added to the link flags in `scripts/build-libktx.sh`.

### Other Emscripten versions

The script insists on Emscripten 4.0.2 (`EXPECTED_EMSCRIPTEN=any` skips the check). Emscripten 7.0.5 was tried: Embind needs C++17, which KTX-Software v4.4.2 does not set, and its glue contains the string `"node:fs"`, which the browser-build check in `vite.config.ts` rejects. `scripts/make-libktx-module.mjs` matches the glue's CommonJS export tail with a whitespace-tolerant regex because a glue we build is formatted differently from Khronos' minified one. It throws a clear error if the tail is not found.

## Branches

- `development` is the integration branch. Pushes publish an npm prerelease.
- `main` is the release branch. Pushes publish the `package.json` version when it is not already on npm.
- Do feature work on a feature branch and open pull requests against `development`. Merge `development` into `main` to release.
- CI runs on pull requests against `development` or `main`, and on pushes to both branches.

## Version

`package.json` `version` is a release version, for example `0.1.0`. Do not put a prerelease suffix there. The publish workflow rejects versions that contain `-`.

When work toward the next release starts, change `version` on `development` in a normal commit (for example `0.1.0` to `0.1.1`) and add a `CHANGELOG.md` entry. Pushes then publish `0.1.1-dev.<run number>` with the npm dist-tag `next`. Merging that commit to `main` publishes `0.1.1` with the dist-tag `latest`, tags `v0.1.1`, and creates a GitHub release.

For `development` prereleases, the workflow changes `package.json` only on the runner (`npm version --no-git-tag-version`). That change is not committed.

## Workflows

`.github/workflows/ci.yml` runs `npm ci`, `npm run build`, and `npm test`.

`.github/workflows/publish.yml` runs the same three commands before publishing:

- `development` publishes `<version>-dev.<GitHub run number>` to the dist-tag `next`. A re-run appends `.<run attempt>` so the version stays unique.
- `main` publishes `<version>` to the dist-tag `latest` only when `npm view` does not already list that version. It then creates the tag `v<version>` and a GitHub release for the pushed commit. If the version is already on npm, the job skips the publish, the tag, and the release.

`npm publish` uses `--provenance`. `publishConfig.access` is `public`.

`.github/workflows/docs.yml` builds the TypeDoc site and deploys `docs/` to GitHub Pages on pushes to `main`, or when started by hand. The reference is published at https://luka712.github.io/ris-ktx2-ts/.

## Repository settings

The workflows do not create branches or change settings. The repository owner configures:

1. Actions secret `NPM_TOKEN`: an npm Automation token, or a granular access token with publish access to `ris-ktx2`. Add it under Settings, Secrets and variables, Actions. Do not commit the token. Classic tokens that prompt for 2FA cannot publish from Actions.
2. A public repository. npm provenance is only issued for public repositories.
3. Settings, Actions, General, Workflow permissions: read and write. The `main` publish job needs `contents: write` to create the git tag and GitHub release. Both publish jobs request `id-token: write` for provenance.
4. Default branch `main`, with `.github/workflows/publish.yml` on it before a provenance publish. npm checks that the publishing workflow exists on the default branch.
5. Branch `development`, created in the repository (not from a pull request workflow) after the publish workflow is on `main`.
6. Settings, Pages, Build and deployment, Source: GitHub Actions.

Trusted publishing (npm OIDC without a token) is not required. Authentication uses `NPM_TOKEN`. Provenance comes from the separate `--provenance` flag.

If `main` publishes the package and then fails before the GitHub release, a re-run skips the publish because the version is already on npm. Create the tag `v<version>` and the GitHub release for that commit by hand.
