/**
 * Adds one icon to the repository: saves the svg in svg/ and registers it in svg.json (file name -> phrases),
 * which is the list the dashboard (index.html) is rendered from.
 *
 * Why: it is the logic of the manually triggered pipeline .github/workflows/add-svg.yml, kept here to have it
 * testable (add_svg.test.ts) and runnable locally. It doesn't touch git: commit and push belong to the pipeline.
 *
 * Input comes in env vars, not arguments: an svg is long and full of characters special for a shell.
 *   SVG_BODY    - content of the file, has to be one <svg ...>...</svg>
 *   SVG_NAME    - file name, with or without ".svg", letters, digits and : _ . - only
 *   SVG_PHRASES - phrases the icon is found by, separated by commas
 *
 * Steps:
 *   1. validate the three values, on any problem exit with code 1 and change nothing
 *   2. find a free file name: "name.svg", taken -> "name_1.svg", taken -> "name_2.svg" ...
 *      (taken = a file in svg/ or a key in svg.json, letter case ignored)
 *   3. write svg/<file> and add the entry at the end of svg.json
 *   4. print the file name, in GitHub Actions also set outputs "file" and "phrases"
 *
 * Examples:
 *   SVG_BODY='<svg ...></svg>' SVG_NAME=trash SVG_PHRASES='delete,  remove' node scripts/add_svg.ts
 *     creates svg/trash.svg, adds "trash.svg": "delete, remove" to svg.json, prints "trash.svg"
 *
 *   the same call again
 *     creates svg/trash_1.svg, prints "trash_1.svg"
 *
 *   SVG_BODY='<div></div>' SVG_NAME=trash SVG_PHRASES=delete node scripts/add_svg.ts
 *     prints "add_svg error: svg body has to start with <svg", exit code 1
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export type AddSvgInput = {
  /** directory with svg/ and svg.json */
  root: string;
  body: string;
  name: string;
  phrases: string;
};

export type AddSvgResult = { file: string; phrases: string };

/** "  Trash.SVG " -> "Trash". Throws on characters which could leave svg/ or break a url */
export function normalizeName(raw: string): string {
  const name = raw.trim().replace(/\.svg$/i, "");

  if (!/^[A-Za-z0-9][A-Za-z0-9:_.-]*$/.test(name)) {
    throw new Error(`file name "${raw}" has to start with a letter or digit and contain only letters, digits and : _ . -`);
  }

  return name;
}

/** " delete,, remove \n" -> "delete, remove" */
export function normalizePhrases(raw: string): string {
  const phrases = raw
    .split(",")
    .map((phrase) => phrase.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  if (phrases.length === 0) {
    throw new Error("at least one search phrase is required");
  }

  return phrases.join(", ");
}

/**
 * Trimmed body. It is only a sanity check of what was pasted, not a sanitizer:
 * the dashboard shows icons through <img>, where an svg can't run scripts anyway.
 */
export function normalizeSvg(raw: string): string {
  const body = raw.trim();

  if (!/^<svg[\s>]/i.test(body)) {
    throw new Error("svg body has to start with <svg");
  }

  if (!/<\/svg>$/i.test(body)) {
    throw new Error("svg body has to end with </svg>");
  }

  if (/<script[\s>]/i.test(body)) {
    throw new Error("svg body can't contain <script>");
  }

  return body;
}

/** "name.svg", or the first free of "name_1.svg", "name_2.svg"... taken: existing file names, any letter case */
export function freeFile(name: string, taken: string[]): string {
  const used = new Set(taken.map((file) => file.toLowerCase()));

  let file = `${name}.svg`;

  for (let i = 1; used.has(file.toLowerCase()); i += 1) {
    file = `${name}_${i}.svg`;
  }

  return file;
}

export function addSvg({ root, body, name, phrases }: AddSvgInput): AddSvgResult {
  const svg = normalizeSvg(body);
  const cleanName = normalizeName(name);
  const cleanPhrases = normalizePhrases(phrases);

  const dir = path.join(root, "svg");
  const jsonFile = path.join(root, "svg.json");

  mkdirSync(dir, { recursive: true });

  const map: Record<string, string> = existsSync(jsonFile) ? JSON.parse(readFileSync(jsonFile, "utf8")) : {};

  const file = freeFile(cleanName, [...readdirSync(dir), ...Object.keys(map)]);

  map[file] = cleanPhrases;

  writeFileSync(path.join(dir, file), `${svg}\n`);
  writeFileSync(jsonFile, `${JSON.stringify(map, null, 4)}\n`);

  return { file, phrases: cleanPhrases };
}

if (import.meta.main) {
  try {
    const result = addSvg({
      root: path.join(import.meta.dirname, ".."),
      body: process.env.SVG_BODY ?? "",
      name: process.env.SVG_NAME ?? "",
      phrases: process.env.SVG_PHRASES ?? "",
    });

    // both values are single line (validated above), so safe in the "key=value" format of GITHUB_OUTPUT
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `file=${result.file}\nphrases=${result.phrases}\n`);
    }

    console.log(result.file);
  } catch (error) {
    console.error(`add_svg error: ${(error as Error).message}`);
    process.exit(1);
  }
}
