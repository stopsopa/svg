/**
 * Removes one icon from the repository: deletes the file from svg/ and its entry from svg.json,
 * the list the dashboard (index.html) is rendered from. The opposite of add_svg.ts.
 *
 * Why: it is the logic of the manually triggered pipeline .github/workflows/delete-svg.yml (started by the
 * form delete.html), kept here to have it testable (delete_svg.test.ts) and runnable locally.
 * It doesn't touch git: commit and push belong to the pipeline.
 *
 * Input comes in an env var, as in add_svg.ts:
 *   SVG_NAME - file name, with or without ".svg", exactly as registered (letter case matters)
 *
 * Steps:
 *   1. validate the name (rules: dashboard/svg_rules.js), which also keeps it inside svg/
 *   2. nothing to remove (no file and no entry): exit with code 1 and change nothing
 *   3. delete svg/<name>.svg and the entry of svg.json. One of the two missing is fine:
 *      the other one is removed, so a half added icon can be cleaned up
 *   4. print the file name, in GitHub Actions also set outputs "file" and "name"
 *
 * Examples:
 *   SVG_NAME=trash node scripts/delete_svg.ts
 *     deletes svg/trash.svg, removes "trash.svg" from svg.json, prints "trash.svg"
 *
 *   the same call again
 *     prints "delete_svg error: icon "trash.svg" doesn't exist", exit code 1
 */
import { appendFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { normalizeName } from "../dashboard/svg_rules.js";

export type DeleteSvgInput = {
  /** directory with svg/ and svg.json */
  root: string;
  name: string;
};

export type DeleteSvgResult = { file: string; name: string };

export function deleteSvg({ root, name }: DeleteSvgInput): DeleteSvgResult {
  const cleanName = normalizeName(name);
  const file = `${cleanName}.svg`;

  const svgFile = path.join(root, "svg", file);
  const jsonFile = path.join(root, "svg.json");

  const map: Record<string, string> = existsSync(jsonFile) ? JSON.parse(readFileSync(jsonFile, "utf8")) : {};

  // listing, not existsSync(): on a file system which ignores letter case (macOS) "A.svg" would find "a.svg"
  const dir = path.join(root, "svg");
  const onDisk = existsSync(dir) && readdirSync(dir).includes(file);
  const registered = Object.hasOwn(map, file);

  if (!onDisk && !registered) {
    throw new Error(`icon "${file}" doesn't exist`);
  }

  if (onDisk) {
    rmSync(svgFile);
  }

  if (registered) {
    delete map[file];
    writeFileSync(jsonFile, `${JSON.stringify(map, null, 4)}\n`);
  }

  return { file, name: cleanName };
}

if (import.meta.main) {
  try {
    const result = deleteSvg({
      root: path.join(import.meta.dirname, ".."),
      name: process.env.SVG_NAME ?? "",
    });

    // both values are single line (validated above), so safe in the "key=value" format of GITHUB_OUTPUT
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `file=${result.file}\nname=${result.name}\n`);
    }

    console.log(result.file);
  } catch (error) {
    console.error(`delete_svg error: ${(error as Error).message}`);
    process.exit(1);
  }
}
