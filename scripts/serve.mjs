// site/를 로컬에서 연다. 사용: node scripts/serve.mjs [포트]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.env.SITE || "site");
const type = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2" };
const port = Number(process.argv[2] || 8788);
http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!f.startsWith(root)) return res.writeHead(403).end();
  if (f.endsWith("/") || (fs.existsSync(f) && fs.statSync(f).isDirectory())) f = path.join(f, "index.html");
  const ok = fs.existsSync(f);
  res.writeHead(ok ? 200 : 404, { "content-type": type[path.extname(ok ? f : "x.html")] || "application/octet-stream" });
  fs.createReadStream(ok ? f : path.join(root, "404.html")).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}`));
