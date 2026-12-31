/**
 * Starting a pipeline of this repository from a page, shared by the forms add.html (add.js) and delete.html (delete.js).
 *
 * Why: a static page can't write to the repository. It starts a manually triggered workflow (workflow_dispatch)
 * through the REST API of GitHub with the token of the user, and the workflow does the commit.
 *
 * Token: fine-grained personal access token (SETUP.md), one for all workflows of the repository,
 * kept in localStorage under TOKEN_KEY, sent only to api.github.com.
 */
export const REPO = "stopsopa/svg";
export const BRANCH = "main";
export const TOKEN_KEY = "svg_github_token";

/** null: started. Otherwise what went wrong, for the user. workflow: file name, for example "add-svg.yml" */
export async function startWorkflow(workflow, inputs, token) {
  const response = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({ ref: BRANCH, inputs }),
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
 * "<text> <github icon> runs of the pipeline", new nodes on every call: the same message is shown in the status
 * line and in a toast. class "gcp-css" on it: a toast lives outside of <main class="gcp-css">, and the look of
 * the link and of the icon comes from there
 */
export function startedMessage(text, workflow, testid) {
  const message = document.createElement("span");
  message.className = "gcp-css";

  const link = document.createElement("a");
  link.href = `https://github.com/${REPO}/actions/workflows/${workflow}`;
  link.target = "_blank";
  link.dataset.testid = testid;
  link.textContent = "runs of the pipeline";

  // svg of the icon: gcp-css-icons.css
  const icon = document.createElement("span");
  icon.className = "gcp-icon";
  icon.dataset.icon = "github";

  message.append(`${text} `, icon, " ", link);

  return message;
}
