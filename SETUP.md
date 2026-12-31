# Setup

Things to do by hand, once. Nothing here is needed for local work (`xx dev`).

## 1. Turn on GitHub Pages

- push the repository to `main` (workflows have to be on GitHub first)
- go to https://github.com/stopsopa/svg/settings/pages
- section "Build and deployment" -> "Source" -> pick `GitHub Actions`
- go to https://github.com/stopsopa/svg/actions/workflows/deploy.yml
- press "Run workflow" -> branch `main` -> "Run workflow"
- wait for the green run, then open https://stopsopa.github.io/svg/

Later deploys are automatic: after every push to `main` and after every icon added by the pipeline.

## 2. Create the token for the form `add.html`

- go to https://github.com/settings/personal-access-tokens/new
- "Token name": anything, for example `svg add icon`
- "Expiration": pick one (when it expires repeat this section)
- "Repository access" -> `Only select repositories` -> search for `svg` -> pick `stopsopa/svg`
- "Permissions" -> "Repository permissions" -> "Add permissions" -> search for `Actions` -> set `Read and write`
  (`Metadata: Read-only` is added by GitHub, leave it)
- press "Generate token" and copy it (`github_pat_...`), it is shown only once

The same token serves both forms: `add.html` and `delete.html`.

## 3. Give the token to the form

- go to https://stopsopa.github.io/svg/add.html
- paste the token into "GitHub token"
- fill the rest and press "Add icon": after the first successful run the token is saved in this browser
  (`localStorage`) and the field disappears
- other browser or device: paste it again
- wrong or expired token: press "Forget token", paste the new one

## Deleting an icon

- on the dashboard press the trash button on the card of the icon -> "Yes, delete" (or Enter, Esc = no):
  it opens `delete.html?name=<name>`
- press "Delete icon" -> "Yes, delete" (the token is asked for when this browser has none saved)

## Link prefilling the form

```
https://stopsopa.github.io/svg/add.html#name=<name>&search=<phrases>&svg=<svg>
```

- every value through `encodeURIComponent()`
- `?` works too in place of `#`, but a long svg may be refused by the server: prefer `#`
- locally: `xx dev` -> http://localhost:8787/add.html#name=test (the token and the pipeline work from there too)
