import {readFileSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {describe, expect, it} from "vitest";

// libktx must not need `unsafe-eval` in a page's Content Security Policy. Embind creates its bindings with
// `new Function` unless libktx is linked with -sDYNAMIC_EXECUTION=0 (see scripts/build-libktx.sh and
// CONTRIBUTING.md, "Rebuilding libktx"). If someone swaps in a stock Khronos libktx.js, these tests fail.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

describe.each(["libktx.js", "libktx.mjs"])("%s", (file) => {
    const source = readFileSync(resolve(root, file), "utf8");

    it("does not call new Function", () => {
        // Embind's `newFunc(Function, args)` helper is the other way to reach the Function constructor.
        expect(source).not.toMatch(/new\s+Function\b/);
        expect(source).not.toMatch(/newFunc\(\s*Function\b/);
    });

    it("does not call eval", () => {
        expect(source).not.toMatch(/(^|[^\w.$])eval\s*\(/);
    });
});
