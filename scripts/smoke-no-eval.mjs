// Loads the built package (dist/) and uses libktx while JavaScript string evaluation is disabled, which is what a
// Content Security Policy without 'unsafe-eval' does in a browser. Run it with
//
//   npm run build && npm run smoke:no-eval
//
// (the npm script passes `node --disallow-code-generation-from-strings`). It fails if libktx or the wrapper calls
// `new Function` or `eval`. tests/no-eval.test.ts checks the glue text; this checks the behaviour end to end.
import {readFileSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const dist = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist");

try {
    new Function("return 1")();
    console.error("smoke-no-eval: string evaluation is still allowed. Run it with --disallow-code-generation-from-strings.");
    process.exit(2);
} catch {
    // Expected: this is the restriction the rest of the script has to work under.
}

const {Ktx2Factory, KtxAstcBlockDimension, KtxAstcQualityLevel, KtxErrorCode, KtxTranscodeFormat} =
    await import(pathToFileURL(resolve(dist, "index.js")).href);

const factory = new Ktx2Factory();
await factory.initializeAsync({wasmBinary: readFileSync(resolve(dist, "ris_ktx2.wasm"))});

function check(what, ok) {
    console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
    if (!ok) {
        process.exitCode = 1;
    }
}

const pixels = new Uint8Array(64 * 64 * 4).map((_, i) => (i * 7) & 255);

// ASTC compression, key/value data, writing and reading back a file.
const astc = factory.create({baseWidth: 64, baseHeight: 64});
check("setImageFromMemory", astc.setImageFromMemory(0, 0, 0, pixels) === KtxErrorCode.Success);
check("compressAstc", astc.compressAstc({blockDimension: KtxAstcBlockDimension.D6x6, qualityLevel: KtxAstcQualityLevel.Fastest}) === KtxErrorCode.Success);
astc.addKVPairString("key", "value");
const file = astc.writeToMemory();
const reloaded = factory.createFromBuffer(file);
check("write, reload and read kvData", reloaded.baseWidth === 64 && reloaded.kvData.key === "value");

// Basis compression and transcoding.
const basis = factory.create({baseWidth: 64, baseHeight: 64});
basis.setImageFromMemory(0, 0, 0, pixels);
check("compressBasis", basis.compressBasis({uastc: false, compressionLevel: 1, qualityLevel: 32}) === KtxErrorCode.Success);
check("transcodeBasis", basis.transcodeBasis(KtxTranscodeFormat.RGBA32, 0) === KtxErrorCode.Success);
check("getImage", basis.getImage(0, 0, 0).length === 64 * 64 * 4);
