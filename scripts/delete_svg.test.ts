/**
 * Tests of delete_svg.ts, each in its own temporary directory, the repository is not touched.
 *
 * node --test scripts/delete_svg.test.ts
 */
import { describe, it } from "node:test";
import assert from "node:assert";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { deleteSvg } from "./delete_svg.ts";

/** directory with svg/a.svg, svg/b:1.svg and both registered in svg.json */
function newRoot() {
  const root = mkdtempSync(path.join(tmpdir(), "delete_svg-"));

  mkdirSync(path.join(root, "svg"));
  writeFileSync(path.join(root, "svg", "a.svg"), "<svg></svg>\n");
  writeFileSync(path.join(root, "svg", "b:1.svg"), "<svg></svg>\n");
  writeFileSync(path.join(root, "svg.json"), '{\n    "a.svg": "first",\n    "b:1.svg": "second"\n}\n');

  return root;
}

const readJson = (root: string) => JSON.parse(readFileSync(path.join(root, "svg.json"), "utf8"));

describe("describe_test: scripts/delete_svg.ts", () => {
  it("removes the file and the entry", () => {
    const root = newRoot();

    assert.deepStrictEqual(deleteSvg({ root, name: "b:1.svg" }), { file: "b:1.svg", name: "b:1" });
    assert.strictEqual(existsSync(path.join(root, "svg", "b:1.svg")), false);
    assert.strictEqual(existsSync(path.join(root, "svg", "a.svg")), true);
    assert.deepStrictEqual(readJson(root), { "a.svg": "first" });
    assert.strictEqual(readFileSync(path.join(root, "svg.json"), "utf8"), '{\n    "a.svg": "first"\n}\n');
  });

  it("second delete of the same icon fails and changes nothing", () => {
    const root = newRoot();

    deleteSvg({ root, name: "a" });

    assert.throws(() => deleteSvg({ root, name: "a" }), /doesn't exist/);
    assert.deepStrictEqual(readJson(root), { "b:1.svg": "second" });
  });

  it("cleans up a half added icon", () => {
    const root = newRoot();

    writeFileSync(path.join(root, "svg", "only-file.svg"), "<svg></svg>\n");
    writeFileSync(path.join(root, "svg.json"), '{\n    "a.svg": "first",\n    "only-entry.svg": "x"\n}\n');

    assert.strictEqual(deleteSvg({ root, name: "only-file" }).file, "only-file.svg");
    assert.strictEqual(existsSync(path.join(root, "svg", "only-file.svg")), false);

    assert.strictEqual(deleteSvg({ root, name: "only-entry" }).file, "only-entry.svg");
    assert.deepStrictEqual(readJson(root), { "a.svg": "first" });
  });

  it("name can't leave svg/", () => {
    const root = newRoot();

    assert.throws(() => deleteSvg({ root, name: "../svg" }), /file name/);
    assert.throws(() => deleteSvg({ root, name: "" }), /file name/);
    assert.throws(() => deleteSvg({ root, name: "A" }), /doesn't exist/);
    assert.deepStrictEqual(Object.keys(readJson(root)), ["a.svg", "b:1.svg"]);
  });
});
