/**
 * Tests of add_svg.ts, each in its own temporary directory, the repository is not touched.
 *
 * node --test scripts/add_svg.test.ts
 */
import { describe, it } from "node:test";
import assert from "node:assert";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { addSvg, freeFile, normalizeName, normalizePhrases, normalizeSvg } from "./add_svg.ts";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>';

const newRoot = () => mkdtempSync(path.join(tmpdir(), "add_svg-"));

const readJson = (root: string) => JSON.parse(readFileSync(path.join(root, "svg.json"), "utf8"));

describe("describe_test: scripts/add_svg.ts", () => {
  it("normalizeName", () => {
    assert.strictEqual(normalizeName(" trash.SVG "), "trash");
    assert.strictEqual(normalizeName("boxicons:pause:push"), "boxicons:pause:push");
    assert.throws(() => normalizeName("../evil"), /file name/);
    assert.throws(() => normalizeName("a/b"), /file name/);
    assert.throws(() => normalizeName(".svg"), /file name/);
    assert.throws(() => normalizeName("with space"), /file name/);
  });

  it("normalizePhrases", () => {
    assert.strictEqual(normalizePhrases(" delete,, remove \n item ,"), "delete, remove item");
    assert.throws(() => normalizePhrases(" , "), /at least one/);
  });

  it("normalizeSvg", () => {
    assert.strictEqual(normalizeSvg(`\n ${SVG} \n`), SVG);
    assert.throws(() => normalizeSvg("<div></div>"), /start with <svg/);
    assert.throws(() => normalizeSvg("<svg>"), /end with <\/svg>/);
    assert.throws(() => normalizeSvg("<svg><script>alert(1)</script></svg>"), /<script>/);
  });

  it("freeFile", () => {
    assert.strictEqual(freeFile("a", []), "a.svg");
    assert.strictEqual(freeFile("a", ["A.svg"]), "a_1.svg");
    assert.strictEqual(freeFile("a", ["a.svg", "a_1.svg", "a_3.svg"]), "a_2.svg");
  });

  it("addSvg - new file, then collisions", () => {
    const root = newRoot();

    writeFileSync(path.join(root, "svg.json"), '{\n    "old.svg": "old"\n}\n');

    assert.deepStrictEqual(addSvg({ root, body: SVG, name: "trash", phrases: "delete,remove" }), {
      file: "trash.svg",
      phrases: "delete, remove",
    });
    assert.strictEqual(addSvg({ root, body: SVG, name: "trash.svg", phrases: "x" }).file, "trash_1.svg");
    assert.strictEqual(addSvg({ root, body: SVG, name: "trash", phrases: "y" }).file, "trash_2.svg");
    // registered in svg.json only, no file in svg/
    assert.strictEqual(addSvg({ root, body: SVG, name: "old", phrases: "z" }).file, "old_1.svg");

    assert.strictEqual(readFileSync(path.join(root, "svg", "trash.svg"), "utf8"), `${SVG}\n`);
    assert.deepStrictEqual(Object.entries(readJson(root)), [
      ["old.svg", "old"],
      ["trash.svg", "delete, remove"],
      ["trash_1.svg", "x"],
      ["trash_2.svg", "y"],
      ["old_1.svg", "z"],
    ]);
  });

  it("addSvg - invalid input changes nothing", () => {
    const root = newRoot();

    assert.throws(() => addSvg({ root, body: "nope", name: "a", phrases: "a" }), /start with <svg/);
    assert.throws(() => addSvg({ root, body: SVG, name: "a/b", phrases: "a" }), /file name/);
    assert.throws(() => addSvg({ root, body: SVG, name: "a", phrases: "" }), /at least one/);
    assert.throws(() => readJson(root), /ENOENT/);
  });
});
