import {readFileSync} from "node:fs";
import {dirname, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {describe, expect, it} from "vitest";

// ris_ktx2 must not need `unsafe-eval` in a page's Content Security Policy. Embind creates its bindings with
// `new Function` unless ris-ktx2-cpp is linked with -sDYNAMIC_EXECUTION=0.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

describe.each(["ris_ktx2.mjs", "ris_ktx2_mt.mjs"])("%s", (fileName) => {
    const source = readFileSync(resolve(root, fileName), "utf8");

    it("does not call new Function", () => {
        expect(source).not.toMatch(/new\s+Function\b/);
        expect(source).not.toMatch(/newFunc\(\s*Function\b/);
    });

    it("does not call eval", () => {
        expect(source).not.toMatch(/(^|[^\w.$])eval\s*\(/);
    });

    it("has no Node-only imports", () => {
        expect(source).not.toMatch(/import\(\s*["']module["']\s*\)/);
        expect(source).not.toMatch(/\brequire\(/);
    });
});
