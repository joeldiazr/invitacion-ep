// Servidor local de la invitación.
//   node tools/serve.mjs          → http://localhost:5260 (solo este PC)
//   node tools/serve.mjs --red    → además https://<IP del PC>:8460 para abrirla en el celular en la misma wifi.
// El sensor de inclinación solo funciona con https, por eso en la red se usa un certificado propio (tools/.cert,
// creado con el openssl que trae Git para Windows). El celular avisa que no es de confianza: hay que aceptarlo.
import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".json": "application/json",
};

function handler(req, res) {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = path.resolve(root, "." + url);
  if (!file.startsWith(root) || file.includes(`${path.sep}tools`)) { res.writeHead(404).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }).end("404"); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(data);
  });
}

http.createServer(handler).listen(5260, () => console.log("Invitación en http://localhost:5260"));

if (process.argv.includes("--red")) {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
  const dir = path.join(here, ".cert"), key = path.join(dir, "clave.pem"), crt = path.join(dir, "cert.pem"), marca = path.join(dir, "ips.txt");
  if (!fs.existsSync(crt) || !fs.existsSync(marca) || fs.readFileSync(marca, "utf8") !== ips.join(",")) {
    fs.mkdirSync(dir, { recursive: true });
    const san = ["DNS:localhost", "IP:127.0.0.1", ...ips.map((ip) => "IP:" + ip)].join(",");
    const bins = ["openssl", "C:/Program Files/Git/mingw64/bin/openssl.exe", "C:/Program Files/Git/usr/bin/openssl.exe"];
    const ok = bins.some((b) => {
      try {
        execFileSync(b, ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256", "-days", "365", "-keyout", key, "-out", crt,
          "-subj", "/CN=Invitacion local", "-addext", "subjectAltName=" + san], { stdio: "ignore" });
        return true;
      } catch { return false; }
    });
    if (!ok) { console.error("No encontré openssl (viene con Git para Windows)."); process.exit(1); }
    fs.writeFileSync(marca, ips.join(","));
  }
  https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, handler).listen(8460, "0.0.0.0", () => {
    console.log("En el celular (misma wifi):");
    ips.forEach((ip) => console.log(`  https://${ip}:8460/`));
  });
}
