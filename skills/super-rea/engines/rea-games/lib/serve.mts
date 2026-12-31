// A static file server for the demo scripts: one folder, this machine only (127.0.0.1, port chosen by the system).
// A path that does not decode is a 400, one that leaves the folder a 403, a missing file a 404.
//   const s = await serveDir(dir: string); s.url, s.port, await s.close()
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const TYPES: Record<string, string> = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".gif": "image/gif" };

export function serveDir(dir: string) {
  const base = path.resolve(dir);
  const server = http.createServer((q, r) => {
    let f;
    try {
      const url = decodeURIComponent((q.url ?? "/").split(/[?#]/)[0]);
      if (url.includes("\0")) throw new Error("NUL");
      f = path.resolve(base, "." + (url.endsWith("/") ? url + "index.html" : url));
    } catch { r.statusCode = 400; r.end(); return; }
    if (!f.startsWith(base + path.sep)) { r.statusCode = 403; r.end(); return; }
    try {
      const body = fs.readFileSync(f);
      r.setHeader("content-type", TYPES[path.extname(f).toLowerCase()] ?? "application/octet-stream");
      r.end(body);
    } catch { r.statusCode = 404; r.end(); }
  });
  return new Promise<{server: http.Server; port: number; url: string; close(): Promise<void>}>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") return reject(new Error("Expected a TCP socket"));
      const { port } = addr;
      resolve({
        server, port, url: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>((done) => { server.close(() => done()); server.closeAllConnections(); }),
      });
    });
  });
}
