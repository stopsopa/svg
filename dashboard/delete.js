/**
 * Page removing one icon from the repository (delete.html).
 *
 * Why: the dashboard is a static page and can't write to the repository. Its link "delete" opens this page,
 * which shows the icon once more (to be sure it is the right one) and, after a confirmation, starts the
 * pipeline .github/workflows/delete-svg.yml through the REST API of GitHub (github.js). The pipeline deletes
 * the file, its entry of svg.json, commits "delete icon: <name>" and releases the pages.
 *
 * Url: delete.html?name=<name>   (also delete.html#name=<name>, "#" wins)
 *   <name>: file name without ".svg", encoded with encodeURIComponent(), for example "clone".
 *   With the prefix shown on the dashboard ("stopsopa:clone") it works too, when no icon has that exact name.
 *
 * 1. read the name from the url, load svg.json: the icon has to be registered there, else nothing to delete
 * 2. show the icon, its name and phrases
 * 3. "Delete icon" -> confirmation next to the button -> "Yes, delete": start the pipeline
 *
 * "Delete icon" stays locked after a success: the icon is gone, there is nothing more to do on this page.
 * Every outcome is also shown as a toast in the top right corner (toast.js).
 */
import { show } from "./toast.js";
import { TOKEN_KEY, startWorkflow, startedMessage } from "./github.js";
import { normalizeName } from "./svg_rules.js";

const WORKFLOW = "delete-svg.yml";

/** the same prefix as on the dashboard (dashboard.js) */
const PREFIX = "stopsopa:";

const byId = (id) => document.getElementById(id);

const deleteButton = byId("delete");
const forgetButton = byId("forget");
const confirmBox = byId("confirm-delete");
const tokenInput = byId("token");
const tokenWrapper = byId("token-wrapper");
const statusLine = byId("status");
const card = document.querySelector(".delete_card");
const previews = byId("preview").querySelectorAll("img");

/** name of the icon to delete, without ".svg". null: nothing valid in the url or not registered in svg.json */
let name = null;

/** the pipeline was started: the button never unlocks again */
let done = false;

function setStatus(message, failure = false) {
  statusLine.textContent = message;
  statusLine.classList.toggle("delete_failure", failure);
}

/** one toast for the whole attempt (the same key): "starting" turns into the result in place */
function toast(message, intent, timeout) {
  show({ key: "delete-icon", message, intent, timeout, position: "top-right" });
}

function setTokenError(message) {
  const error = byId("token-error");

  tokenWrapper.toggleAttribute("data-error", Boolean(message));
  error.textContent = message ?? "";

  if (message) {
    tokenInput.setAttribute("aria-invalid", "true");
    tokenInput.setAttribute("aria-describedby", "token-helper token-error");
  } else {
    tokenInput.removeAttribute("aria-invalid");
    tokenInput.setAttribute("aria-describedby", "token-helper");
  }
}

/** token field only when no token is saved, "Forget token" only when one is */
function refreshToken() {
  const stored = localStorage.getItem(TOKEN_KEY);

  tokenWrapper.hidden = Boolean(stored);
  forgetButton.hidden = !stored;
}

function nameFromUrl() {
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));

  return hash.get("name") ?? query.get("name") ?? "";
}

/** the registered name the url points to, null when there is none */
function findName(raw, map) {
  const candidates = [raw];

  if (raw.startsWith(PREFIX)) {
    candidates.push(raw.slice(PREFIX.length));
  }

  for (const candidate of candidates) {
    try {
      const clean = normalizeName(candidate);

      if (Object.hasOwn(map, `${clean}.svg`)) {
        return clean;
      }
    } catch {
      // not a valid file name: try the next candidate
    }
  }

  return null;
}

async function load() {
  const raw = nameFromUrl();

  if (raw.trim() === "") {
    setStatus("No icon given: open this page with ?name=<name of the icon>, or use the link of a card of the dashboard.", true);
    return;
  }

  let map;

  try {
    // timestamp: never a cached copy (browser, cdn of GitHub Pages), an icon deleted a moment ago is not offered again
    const response = await fetch(`./svg.json?_=${Date.now()}`, { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`http status ${response.status}`);
    }

    map = await response.json();
  } catch (error) {
    setStatus(`Can't load svg.json: ${error.message}`, true);
    return;
  }

  name = findName(raw, map);

  if (name === null) {
    byId("icon-name").textContent = raw;
    setStatus(`Icon "${raw}" is not on the list (svg.json): already deleted, or the name is wrong.`, true);
    return;
  }

  const file = `${name}.svg`;

  for (const img of previews) {
    img.addEventListener("error", () => card.classList.add("delete_broken"));
    // names of files may contain ":" and other special characters
    img.src = `./svg/${encodeURIComponent(file)}`;
  }

  byId("icon-name").textContent = `${PREFIX}${name}`;
  byId("icon-phrases").textContent = map[file];
  byId("confirm-name").textContent = file;

  deleteButton.disabled = false;
}

/** the attempt ended without starting the pipeline: say why and let the user try again */
function giveUp(message) {
  setStatus(message, true);
  toast(message, "danger", 8000);
  deleteButton.disabled = false;
}

async function onConfirmed() {
  confirmBox.hidePopover();

  // locked before anything else. Unlocked only by giveUp()
  deleteButton.disabled = true;

  const typed = tokenInput.value.trim();
  const token = localStorage.getItem(TOKEN_KEY) ?? typed;

  if (token === "") {
    setTokenError("token is required, how to create it: SETUP.md");
    giveUp("Paste the GitHub token first.");
    tokenInput.focus();
    return;
  }

  setTokenError(null);
  setStatus("Starting the pipeline...");
  toast("Starting the pipeline...", "primary", 0);

  try {
    const failure = await startWorkflow(WORKFLOW, { name }, token);

    if (failure) {
      giveUp(failure);
      return;
    }

    done = true;

    // the token works: keep it
    localStorage.setItem(TOKEN_KEY, token);
    tokenInput.value = "";
    refreshToken();

    const text = `Pipeline started, svg/${name}.svg disappears from the dashboard in about a minute. Progress:`;

    statusLine.classList.remove("delete_failure");
    statusLine.replaceChildren(startedMessage(text, WORKFLOW, "delete-link-runs"));

    // stays until closed by hand: its link is the way to the run
    toast(startedMessage(text, WORKFLOW, "delete-toast-link-runs"), "success", 0);
  } catch (error) {
    giveUp(`Can't reach GitHub: ${error.message}`);
  }
}

byId("confirm-yes").addEventListener("click", onConfirmed);

// Enter anywhere in the open confirmation = yes, also when the focus is on "No". Esc = no is native (popover)
confirmBox.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    onConfirmed();
  }
});
byId("form").addEventListener("submit", (event) => event.preventDefault());
tokenInput.addEventListener("input", () => setTokenError(null));

forgetButton.addEventListener("click", () => {
  localStorage.removeItem(TOKEN_KEY);
  refreshToken();
  tokenInput.focus();
});

refreshToken();
load();
