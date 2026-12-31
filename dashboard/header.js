/**
 * Header shared by all pages (index.html, add.html): icons which copy their own name.
 *
 * Why: an icon shown next to a link of the header is also a handy reference. Pressing it copies its name
 * in the "set:icon" format of Iconify (for example "fa7-solid:edit"), ready to paste for AI or into a search.
 *
 * Markup, the name is in data-copy-icon:
 *   <span class="site_icon" role="button" tabindex="0" data-copy-icon="fa7-solid:edit" aria-label="...">
 *     <span class="gcp-icon" data-icon="edit"></span>
 *   </span>
 *
 * The tooltip "copied <name>" is created here, so a page needs only this script. It has its own anchor name,
 * not to clash with the "Copied" of the cards (dashboard.js). Look: .site_icon and .site_copied of dashboard.css
 */
const tooltip = document.createElement("div");
tooltip.popover = "manual";
tooltip.className = "site_copied";
tooltip.dataset.testid = "header-copied-tooltip";
document.body.append(tooltip);

let anchor = null;
let timer = null;

async function copyName(icon) {
  const name = icon.dataset.copyIcon;
  let message = `copied ${name}`;

  try {
    await navigator.clipboard.writeText(name);
  } catch (error) {
    message = `can't copy ${name}: ${error.message}`;
  }

  clearTimeout(timer);
  tooltip.hidePopover();
  anchor?.style.removeProperty("anchor-name");
  anchor = icon;
  anchor.style.setProperty("anchor-name", "--site-copied");
  tooltip.textContent = message;
  tooltip.showPopover();
  timer = setTimeout(() => tooltip.hidePopover(), 1500);
}

document.addEventListener("click", (event) => {
  const icon = event.target.closest("[data-copy-icon]");

  if (icon) {
    copyName(icon);
  }
});

// it is a span with role="button", not a <button>: Enter and Space have to be handled by hand
document.addEventListener("keydown", (event) => {
  const icon = event.target.closest("[data-copy-icon]");

  if (icon && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    copyName(icon);
  }
});
