# Contributing

## Project layout

- `src/index.ts` is the package entry point. Everything public is re-exported from it.
- `src/ktx2-factory.ts` and `src/ktx2-texture-impl.ts` implement `Ktx2Factory` and `Ktx2Texture` on top of the `ris_ktx2` WebAssembly module. `Ktx2TextureImpl` and `Mapper` are marked `@internal`.
- `src/create-ktx-module-async.ts` loads `ris_ktx2.wasm` (or `ris_ktx2_mt.wasm` with `threaded: true`) and imports the `ris_ktx2.mjs` (or `ris_ktx2_mt.mjs`) glue. It must keep working on the main thread and in a Web Worker, with no `document` or `window`.
- The other files in `src/` are the public interfaces and enumerations.
- `tests/` holds the Vitest tests. Some use a mocked `ris_ktx2` module; the `*.wasm.test.ts` files load the real WebAssembly build in Node.
- `ris_ktx2.mjs`, `ris_ktx2.wasm`, and `ris_ktx2.d.mts` (single-threaded), and `ris_ktx2_mt.mjs`, `ris_ktx2_mt.wasm`, and `ris_ktx2_mt.d.mts` (multi-threaded), come from the [`ris-ktx2-cpp` releases](https://github.com/luka712/ris-ktx2-cpp/releases). Do not edit them by hand; see [Updating the WebAssembly build](#updating-the-webassembly-build).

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

## Updating the WebAssembly build

The WebAssembly files are committed. They come from the [`ris-ktx2-cpp` releases](https://github.com/luka712/ris-ktx2-cpp/releases), which compile the `ris-ktx2-cpp` C++ API and Khronos [KTX-Software](https://github.com/KhronosGroup/KTX-Software) (libktx) with Emscripten 7.0.5 and Embind as ES modules. This repository uses the WebAssembly archive of the `v0.2.0` release, `ris_ktx2-v0.2.0-wasm.tar.gz`. It contains two builds with the same API:

- Single-threaded: `ris_ktx2.{mjs,wasm,d.mts}`
- Multi-threaded (`-pthread`): `ris_ktx2_mt.{mjs,wasm,d.mts}`

The archive also contains `ris_ktx2.d.ts` and `ris_ktx2_mt.d.ts`, which are the same declarations under another extension, and a `licenses/` folder.

```sh
curl -LO https://github.com/luka712/ris-ktx2-cpp/releases/download/v0.2.0/ris_ktx2-v0.2.0-wasm.tar.gz
curl -LO https://github.com/luka712/ris-ktx2-cpp/releases/download/v0.2.0/SHA256SUMS.txt
sha256sum -c --ignore-missing SHA256SUMS.txt
tar -xzf ris_ktx2-v0.2.0-wasm.tar.gz
```

Copy those six files to the root of this repository. Then re-apply the worker patch in `ris_ktx2_mt.mjs`: replace `new Worker(new URL("ris_ktx2_mt.mjs", import.meta.url), workerOptions)` with `new Worker(import.meta.url, workerOptions)`, so bundlers emit the worker chunk and hashed file names still load. Run `npm test`, `npm run build`, and `npm run smoke:no-eval` afterwards, and update `THIRD_PARTY_NOTICES.md` and `LICENSES/` if the release's third-party notices change.

The glue is built with `-sDYNAMIC_EXECUTION=0`, so it has no `new Function` and no `eval`. `tests/no-eval.test.ts` fails if either comes back, and `npm run smoke:no-eval` runs the built package under `node --disallow-code-generation-from-strings`. `'wasm-unsafe-eval'` is still needed for compiling the WebAssembly.

Emscripten 7.0.5 ignores `Module.wasmBinary`, so `createKtxModuleAsync` passes the wasm bytes through `instantiateWasm`.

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
