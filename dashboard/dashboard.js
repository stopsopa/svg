/**
 * Dashboard of the icons of this repository (index.html): find an icon, look at it, copy its name or its svg.
 *
 * svg.json is the only source of the list, because a static page can't list the directory svg/:
 *   { "clone.svg": "clone, mirror" }   file in svg/ -> phrases to find it by, separated by commas
 *
 * 1. load svg.json and render one card per file
 * 2. both filters are fuzzy (fuzzy.js) and have to match together: they show / hide / reorder the cards
 * 3. click on a card or "copy name" copies the file name without ".svg" and with the prefix "stopsopa:",
 *    "copy svg" copies content of the file
 */
import { filterIcons, fuzzyMatch, fuzzyMatchAny, splitPhrases } from "./fuzzy.js";

/**
 * Shown before the name of every icon and copied with it ("clone" -> "stopsopa:clone"): the same "set:icon"
 * format as names of Iconify, so it is clear the icon comes from this collection. Only for showing and copying:
 * files, svg.json and "Filter by name" use the bare name.
 */
const PREFIX = "stopsopa:";

const byId = (id) => document.getElementById(id);

const phraseInput = byId("phrase");
const nameInput = byId("name");
const statusLine = byId("status");
const grid = byId("grid");
const copied = byId("copied");

/** file name -> its card, created once, so filtering doesn't load the pictures again */
const cards = new Map();

let icons = [];
let shown = 0;
let picked = null;
let copiedAnchor = null;
let copiedTimer = null;

function setStatus(message) {
  statusLine.textContent = `${shown} of ${icons.length} icons. ${message}`;
}

// names of files may contain ":" and other special characters
const toUrl = (file) => `./svg/${encodeURIComponent(file)}`;

function element(tag, className, testid) {
  const node = document.createElement(tag);
  node.className = className;

  if (testid) {
    node.dataset.testid = testid;
  }

  return node;
}

/** nodes of the text with the matched letters in <mark> */
function highlighted(text, match) {
  const positions = new Set(match?.positions);

  return Array.from({ length: text.length }, (_, i) => {
    if (positions.has(i)) {
      const mark = element("mark", "icons_match");
      mark.textContent = text[i];
      return mark;
    }

    return text[i];
  });
}

function createCard({ file, name }) {
  const root = element("div", "icons_card", `icon-${name}`);
  root.dataset.file = file;

  // <img>: an icon can't run scripts or clash with ids of other icons
  const sizes = element("span", "icons_sizes");

  for (const size of [64, 24]) {
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.height = size;
    img.style.maxWidth = `${size * 1.5}px`;
    img.addEventListener("error", () => root.classList.add("icons_broken"));
    img.src = toUrl(file);
    sizes.append(img);
  }

  const nameNode = element("div", "icons_name", `icon-name-${name}`);
  const phrasesNode = element("div", "icons_phrases", `icon-phrases-${name}`);
  const actions = element("div", "icons_actions");

  for (const action of ["name", "svg"]) {
    const button = element("button", "secondary", `icon-copy-${action}-${name}`);
    button.type = "button";
    button.dataset.action = action;
    button.textContent = `copy ${action}`;
    actions.append(button);
  }

  root.append(sizes, nameNode, phrasesNode, actions);

  return { root, nameNode, phrasesNode };
}

function render() {
  const queries = splitPhrases(phraseInput.value);
  const list = filterIcons(icons, phraseInput.value, nameInput.value);

  const nodes = list.map(({ file, name, phrases }) => {
    const { root, nameNode, phrasesNode } = cards.get(file);

    nameNode.replaceChildren(PREFIX, ...highlighted(name, fuzzyMatch(name, nameInput.value)));
    phrasesNode.replaceChildren(
      ...phrases.flatMap((phrase, i) => {
        const nodes = highlighted(phrase, fuzzyMatchAny(phrase, queries));
        return i === 0 ? nodes : [", ", ...nodes];
      })
    );

    return root;
  });

  grid.replaceChildren(...nodes);
  shown = list.length;
  setStatus("Click an icon to copy its name.");
}

/** "Copied" above the pressed button: moves the anchor name (dashboard.css) to it */
function showCopied(anchor) {
  clearTimeout(copiedTimer);
  copied.hidePopover();
  copiedAnchor?.style.removeProperty("anchor-name");
  copiedAnchor = anchor;
  anchor.style.setProperty("anchor-name", "--icons-copied");
  copied.showPopover();
  copiedTimer = setTimeout(() => copied.hidePopover(), 1500);
}

async function loadSvg(file) {
  const response = await fetch(toUrl(file));

  if (!response.ok) {
    throw new Error(`http status ${response.status}`);
  }

  const svg = await response.text();

  if (svg.trim() === "") {
    throw new Error("file is empty");
  }

  return svg;
}

/** promise given to ClipboardItem: Safari refuses to copy when the file is awaited before calling write() */
async function copySvg(file) {
  const content = loadSvg(file);
  const blob = content.then((svg) => new Blob([svg], { type: "text/plain" }));

  // the clipboard may reject first, with its own less useful error
  blob.catch(() => {});

  try {
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
  } catch (error) {
    await content;
    throw error;
  }
}

async function onGridClick(event) {
  const root = event.target.closest("[data-file]");

  if (!root) {
    return;
  }

  // click on the card outside of the buttons = "copy name"
  const button = event.target.closest("[data-action]") ?? root.querySelector('[data-action="name"]');
  const { file, name } = icons.find((icon) => icon.file === root.dataset.file);
  const fullName = `${PREFIX}${name}`;
  const what = button.dataset.action === "svg" ? `svg of ${fullName}` : fullName;

  picked?.classList.remove("icons_picked");
  picked = root;
  picked.classList.add("icons_picked");

  try {
    if (button.dataset.action === "svg") {
      await copySvg(file);
    } else {
      await navigator.clipboard.writeText(fullName);
    }

    showCopied(button);
    setStatus(`Copied ${what}.`);
  } catch (error) {
    setStatus(`Can't copy ${what}: ${error.message}`);
  }
}

async function start() {
  try {
    // timestamp: never a cached copy (browser, cdn of GitHub Pages), an icon added a moment ago has to be listed
    const response = await fetch(`./svg.json?_=${Date.now()}`, { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`http status ${response.status}`);
    }

    const map = await response.json();

    icons = Object.entries(map).map(([file, phrases]) => ({
      file,
      name: file.replace(/\.svg$/i, ""),
      phrases: splitPhrases(phrases),
    }));
  } catch (error) {
    statusLine.textContent = `Can't load svg.json: ${error.message}`;
    return;
  }

  for (const icon of icons) {
    cards.set(icon.file, createCard(icon));
  }

  phraseInput.addEventListener("input", render);
  nameInput.addEventListener("input", render);
  grid.addEventListener("click", onGridClick);
  render();
}

byId("filters").addEventListener("submit", (event) => event.preventDefault());

start();
