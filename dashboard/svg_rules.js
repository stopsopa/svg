/**
 * Rules of a new icon: what is a valid svg body, file name and list of phrases, and which file name is free.
 *
 * One file for both sides on purpose, so the form can't promise something the pipeline will refuse:
 *   - browser: add.js (form add.html) validates while typing and shows the final file name
 *   - node:    scripts/add_svg.ts (pipeline .github/workflows/add-svg.yml) does the real work
 *
 * That is why it is plain JavaScript living with the static files (scripts/ is not loaded by any page)
 * and has no DOM and no node api. Every normalize* returns the cleaned value or throws an Error with
 * a message for the user. Tests: scripts/add_svg.test.ts
 */

/** limit of GitHub for all inputs of one workflow_dispatch together */
export const MAX_INPUTS_LENGTH = 65535;

/** "  Trash.SVG " -> "Trash". Throws on characters which could leave svg/ or break a url */
export function normalizeName(raw) {
  const name = raw.trim().replace(/\.svg$/i, "");

  if (!/^[A-Za-z0-9][A-Za-z0-9:_.-]*$/.test(name)) {
    throw new Error(`file name "${raw}" has to start with a letter or digit and contain only letters, digits and : _ . -`);
  }

  return name;
}

/** " delete,, remove \n" -> "delete, remove" */
export function normalizePhrases(raw) {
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
export function normalizeSvg(raw) {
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

/** "name.svg", or the first free of "name:1.svg", "name:2.svg"... taken: existing file names, any letter case */
export function freeFile(name, taken) {
  const used = new Set(taken.map((file) => file.toLowerCase()));

  let file = `${name}.svg`;

  for (let i = 1; used.has(file.toLowerCase()); i += 1) {
    file = `${name}:${i}.svg`;
  }

  return file;
}
