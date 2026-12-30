/**
 * Static server for local development: serves the root directory of this project as it is, the same way
 * GitHub Pages does after the release (.github/workflows/deploy.yml).
 *
 * Why: the dashboard (index.html) loads svg.json with fetch(), which doesn't work from file://.
 * No dependencies and no cache, so a changed file is visible after a plain reload.
 * Registered as "xx dev" (xx.ts).
 *
 * Examples:
 *   node scripts/server.ts
 *     serves the project on http://localhost:8787
 *
 *   PORT=3000 node scripts/server.ts
 *     the same on http://localhost:3000
 *
 *   HOST=0.0.0.0 node scripts/server.ts
 *     reachable also from other devices in the network (default: only this machine)
 *
 * Notes:
 *   - a directory is served through its index.html
 *   - .git and __linked (symlinks to other projects) are never served
 */
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "localhost";

const hidden = new Set([".git", "__linked"]);

const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

/** absolute path of the file for the url, null when it points outside of the project or to a hidden directory */
function resolveFile(url: string): string | null {
  let pathname: string;

  try {
    pathname = decodeURIComponent(new URL(url, "http://localhost").pathname);
  } catch {
    return null;
  }

  const file = path.join(root, pathname);
  const relative = path.relative(root, file);

  if (relative.startsWith("..") || path.isAbsolute(relative) || hidden.has(relative.split(path.sep)[0])) {
    return null;
  }

  return file;
}

const server = createServer(async (req, res) => {
  function end(status: number, message: string) {
    console.log(`${status} ${req.method} ${req.url}`);
    res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(message);
  }

  let file = resolveFile(req.url ?? "/");

  if (file === null) {
    return end(404, "not found");
  }

  try {
    const stats = await stat(file);

    if (stats.isDirectory()) {
      file = path.join(file, "index.html");
      await stat(file);
    }
  } catch {
    return end(404, "not found");
  }

  console.log(`200 ${req.method} ${req.url}`);
  res.writeHead(200, {
    "Content-Type": types[path.extname(file).toLowerCase()] ?? "application/octet-stream",
    "Cache-Control": "no-store",
  });

  if (req.method === "HEAD") {
    return res.end();
  }

  createReadStream(file).pipe(res);
});

server.on("error", (error) => {
  console.error(`server error: ${error.message}`);
  process.exit(1);
});

server.listen(port, host, () => {
  console.log(`\n  serving ${root}\n  http://${host}:${port}\n`);
});
