/**
 * Form adding an icon to the repository (add.html).
 *
 * Why: the pipeline .github/workflows/add-svg.yml can be started from the page of GitHub Actions, but its
 * form has only single line inputs, no preview and says nothing before the run fails. This page collects the
 * same three values with a preview and the same validation as the pipeline (svg_rules.js), then starts
 * the pipeline through the REST API of GitHub. The pipeline itself is not changed and stays the only
 * place which writes to the repository.
 *
 * Prefilling from the url, every value encoded with encodeURIComponent():
 *   add.html#name=<name>&search=<phrases>&svg=<svg>
 *   add.html?name=<name>&search=<phrases>&svg=<svg>
 * Order doesn't matter when reading. The link generated here always has svg last.
 * Prefer "#": that part is never sent to the server, so a long svg can't hit its limit of the url length.
 * When both are given "#" wins.
 *
 * The svg is edited in <ace-editor> (loaded in add.html) and rendered next to it through <img>, big and small
 * as on the dashboard: when the browser can't draw it, the icon is not healthy and can't be submitted.
 *
 * 1. fill the fields from the url, load svg.json (names already taken)
 * 2. on every change: validate, refresh the preview and the final file name (taken: clone -> clone:1 ...)
 * 3. the link opening the form filled as it is now is kept below the buttons, to copy or open
 * 4. submit: POST .../actions/workflows/add-svg.yml/dispatches with the token of the user
 *
 * "Add icon" is locked from the press: until GitHub refuses (fix and try again) or, after a success, until
 * a field is edited, so one icon is not added twice by a second press. Every outcome is also shown
 * as a toast in the top right corner (toast.js), the status line below the form keeps the details.
 *
 * Token: fine-grained personal access token (SETUP.md), kept in localStorage of this browser,
 * sent only to api.github.com.
 */
import { show } from "./toast.js";
import { MAX_INPUTS_LENGTH, freeFile, normalizeName, normalizePhrases, normalizeSvg } from "./svg_rules.js";

const REPO = "stopsopa/svg";
const WORKFLOW = "add-svg.yml";
const BRANCH = "main";
const TOKEN_KEY = "svg_github_token";

const byId = (id) => document.getElementById(id);

const form = byId("form");
const submitButton = byId("submit");
const forgetButton = byId("forget");
const tokenWrapper = byId("token-wrapper");
const nameHelper = byId("name-helper");
const statusLine = byId("status");
const preview = byId("preview");
const previews = preview.querySelectorAll("img");
const svgError = byId("svg-error");
const shareInput = byId("share");
const shareLink = byId("share-link");
const shareCopy = byId("share-copy");
const copied = byId("copied");

const fields = {
  svg: byId("svg"),
  name: byId("name"),
  search: byId("search"),
  token: byId("token"),
};

const NAME_HINT = nameHelper.textContent;

/** file names registered in svg.json, null: not loaded (the pipeline finds the free name anyway) */
let taken = null;

/** empty required fields are reported only after the first attempt to submit */
let submitted = false;

/** the source passed the checks, but the browser failed to draw it */
let broken = false;

let copiedTimer = null;

/** the request to GitHub is on its way: editing a field must not unlock the button */
let sending = false;

function setStatus(message, failure = false) {
  statusLine.textContent = message;
  statusLine.classList.toggle("add_failure", failure);
}

/** the editor is not a gcp-css field: its error has its own place below it */
function setSvgError(input, message) {
  input.parentElement.toggleAttribute("data-error", Boolean(message));
  svgError.textContent = message ?? "";
  svgError.hidden = !message;
}

function setError(input, message) {
  const wrapper = input.closest(".input-wrapper");
  const error = wrapper.querySelector(".error");
  const helper = wrapper.querySelector(".helper-text");

  wrapper.toggleAttribute("data-error", Boolean(message));
  error.textContent = message ?? "";

  if (message) {
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", `${helper.id} ${error.id}`);
  } else {
    input.removeAttribute("aria-invalid");
    input.setAttribute("aria-describedby", helper.id);
  }
}

/** cleaned value of the field, null when it is not valid (the error is shown next to it) */
function check(input, normalize, report = setError) {
  if (input.value.trim() === "" && !submitted) {
    report(input, null);
    return null;
  }

  try {
    const value = normalize(input.value);
    report(input, null);
    return value;
  } catch (error) {
    report(input, error.message);
    return null;
  }
}

function requiredToken(raw) {
  const token = raw.trim();

  if (token === "") {
    throw new Error("token is required, how to create it: SETUP.md");
  }

  return token;
}

/** link opening this page with the fields filled as now, see "Prefilling from the url" at the top */
function refreshShare() {
  const params = new URLSearchParams();

  // svg last: it is the long one, the short values stay readable at the beginning of the link
  for (const key of ["name", "search", "svg"]) {
    const value = fields[key].value.trim();

    if (value !== "") {
      params.set(key, value);
    }
  }

  const hash = params.toString();
  const url = `${location.origin}${location.pathname}${hash === "" ? "" : `#${hash}`}`;

  shareInput.value = url;
  shareLink.href = url;
  shareLink.textContent = url;
}

/** "Copied" above the button: the popover and its look are shared with the dashboard (dashboard.css) */
async function copyShare() {
  try {
    await navigator.clipboard.writeText(shareInput.value);
  } catch (error) {
    setStatus(`Can't copy the link: ${error.message}`, true);
    return;
  }

  clearTimeout(copiedTimer);
  copied.hidePopover();
  shareCopy.style.setProperty("anchor-name", "--icons-copied");
  copied.showPopover();
  copiedTimer = setTimeout(() => copied.hidePopover(), 1500);
}

/** validates all fields, refreshes the preview and the final name. Returns the values, null when any is invalid */
function refresh() {
  refreshShare();

  const svg = check(fields.svg, normalizeSvg, setSvgError);
  const name = check(fields.name, normalizeName);
  const phrases = check(fields.search, normalizePhrases);
  const stored = localStorage.getItem(TOKEN_KEY);
  const token = stored ?? check(fields.token, requiredToken);

  // <img>: the pasted svg can't run scripts in this page
  const src = svg ? `data:image/svg+xml,${encodeURIComponent(svg)}` : null;

  for (const img of previews) {
    if (src === null) {
      img.removeAttribute("src");
    } else if (img.getAttribute("src") !== src) {
      img.src = src;
    }
  }

  if (src === null) {
    setBroken(false);
  }

  if (name && taken) {
    const file = freeFile(name, taken);
    const collision = file === `${name}.svg` ? "" : ` ("${name}.svg" is already taken)`;

    nameHelper.textContent = `Will be saved as svg/${file}${collision}`;
  } else if (name) {
    nameHelper.textContent = `Will be saved as svg/${name}.svg, or with :1, :2... when taken`;
  } else {
    nameHelper.textContent = NAME_HINT;
  }

  tokenWrapper.hidden = Boolean(stored);
  forgetButton.hidden = !stored;

  if (svg && name && phrases && token) {
    return { svg, name, phrases, token };
  }

  return null;
}

function setBroken(value) {
  broken = value;
  preview.classList.toggle("add_broken", value);
}

/** null: started. Otherwise what went wrong, for the user */
async function startPipeline({ svg, name, phrases, token }) {
  const response = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({ ref: BRANCH, inputs: { svg, name, phrases } }),
  });

  if (response.ok) {
    return null;
  }

  let details = "";

  try {
    const body = await response.json();
    details = body.message ?? "";
  } catch {
    // no json in the response: the status alone has to do
  }

  if (response.status === 401) {
    return `GitHub rejected the token (401 ${details}). Press "Forget token" and paste a valid one.`;
  }

  if (response.status === 403 || response.status === 404) {
    return `GitHub refused (${response.status} ${details}). The token needs access to ${REPO} with Actions: read and write.`;
  }

  return `GitHub responded with ${response.status} ${details}`;
}

/**
 * "Pipeline started ... Progress: <github icon> runs of the pipeline", new nodes on every call: the same message
 * is shown in the status line and in the toast. class "gcp-css" on it: a toast lives outside of <main class="gcp-css">,
 * and the look of the link and of the icon comes from there
 */
function startedMessage(file, testid) {
  const message = document.createElement("span");
  message.className = "gcp-css";

  const link = document.createElement("a");
  link.href = `https://github.com/${REPO}/actions/workflows/${WORKFLOW}`;
  link.target = "_blank";
  link.dataset.testid = testid;
  link.textContent = "runs of the pipeline";

  // svg of the icon: gcp-css-icons.css
  const icon = document.createElement("span");
  icon.className = "gcp-icon";
  icon.dataset.icon = "github";

  message.append(`Pipeline started for svg/${file}. It is on the dashboard in about a minute. Progress: `, icon, " ", link);

  return message;
}

/** one toast for the whole attempt (the same key): "starting" turns into the result in place */
function toast(message, intent, timeout) {
  show({ key: "add-icon", message, intent, timeout, position: "top-right" });
}

/** the attempt ended without starting the pipeline: say why and let the user try again */
function giveUp(message) {
  setStatus(message, true);
  toast(message, "danger", 8000);
  submitButton.disabled = false;
}

async function onSubmit(event) {
  event.preventDefault();

  // locked before anything else. Unlocked by giveUp(), or after a success by editing a field (unlock())
  submitButton.disabled = true;
  submitted = true;

  const values = refresh();

  if (!values) {
    giveUp("Fix the fields marked red.");
    return;
  }

  if (broken) {
    giveUp("The browser can't render this svg, fix its source first.");
    return;
  }

  if (values.svg.length + values.name.length + values.phrases.length > MAX_INPUTS_LENGTH) {
    giveUp(`Too long: GitHub accepts ${MAX_INPUTS_LENGTH} characters for all fields together.`);
    return;
  }

  setStatus("Starting the pipeline...");
  toast("Starting the pipeline...", "primary", 0);

  sending = true;

  try {
    const failure = await startPipeline(values);

    if (failure) {
      giveUp(failure);
      return;
    }

    // the token works: keep it, and remember the name so the next icon gets the next free one
    localStorage.setItem(TOKEN_KEY, values.token);
    fields.token.value = "";

    const file = freeFile(values.name, taken ?? []);
    taken?.push(file);
    refresh();

    statusLine.classList.remove("add_failure");
    statusLine.replaceChildren(startedMessage(file, "add-link-runs"));

    // stays until closed by hand: its link is the way to the run
    toast(startedMessage(file, "add-toast-link-runs"), "success", 0);
  } catch (error) {
    giveUp(`Can't reach GitHub: ${error.message}`);
  } finally {
    sending = false;
  }
}

/** after a success the button stays locked until the form is changed */
function unlock() {
  if (!sending) {
    submitButton.disabled = false;
  }
}

async function loadTaken() {
  try {
    // timestamp: never a cached copy (browser, cdn of GitHub Pages), the names taken have to be current
    const response = await fetch(`./svg.json?_=${Date.now()}`, { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`http status ${response.status}`);
    }

    const map = await response.json();

    taken = Object.keys(map);
    refresh();
  } catch (error) {
    setStatus(`Can't load svg.json (${error.message}): the final file name is decided by the pipeline.`, true);
  }
}

function prefill() {
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));

  for (const key of ["svg", "name", "search"]) {
    fields[key].value = hash.get(key) ?? query.get(key) ?? "";
  }
}

for (const input of Object.values(fields)) {
  input.addEventListener("input", refresh);
  input.addEventListener("input", unlock);
}

for (const img of previews) {
  img.addEventListener("load", () => setBroken(false));
  img.addEventListener("error", () => setBroken(true));
}

form.addEventListener("submit", onSubmit);
shareCopy.addEventListener("click", copyShare);
shareInput.addEventListener("focus", () => shareInput.select());

forgetButton.addEventListener("click", () => {
  localStorage.removeItem(TOKEN_KEY);
  refresh();
  fields.token.focus();
});

// assigning the value of <ace-editor> is safe at any time, reading it only when the element is defined
prefill();
await customElements.whenDefined("ace-editor");
refresh();
loadTaken();
