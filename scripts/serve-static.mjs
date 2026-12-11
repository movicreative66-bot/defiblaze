// Minimal static server for the exported site in /out (no dependencies).
// Mirrors a static host: /path/ → /path/index.html, unknown paths → 404.html.
// Usage: npm run preview  (after npm run build)
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

// /out next to this script's project, whatever the current directory is.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "out");
const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  const full = path.join(root, clean);
  if (!full.startsWith(root)) return null;
  if (existsSync(full) && statSync(full).isFile()) return full;
  const index = path.join(full, "index.html");
  if (existsSync(index)) return index;
  return null;
}

createServer((req, res) => {
  const url = req.url || "/";
  // Like Cloudflare Pages: /es/uni → /es/uni/
  if (!url.split("?")[0].endsWith("/") && !path.extname(url.split("?")[0]) && resolveFile(`${url.split("?")[0]}/`)) {
    res.writeHead(308, { Location: `${url.split("?")[0]}/` });
    return res.end();
  }
  const file = resolveFile(url);
  if (!file) {
    res.writeHead(404, { "Content-Type": types[".html"] });
    return createReadStream(path.join(root, "404.html")).pipe(res);
  }
  // Extension-less metadata files (Open Graph images) are PNGs.
  const type = types[path.extname(file)] || (path.basename(file) === "opengraph-image" ? "image/png" : "application/octet-stream");
  res.writeHead(200, { "Content-Type": type });
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Serving ${root} on http://localhost:${port}`));
