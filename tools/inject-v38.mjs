import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

const root = "C:/Users/Administrator/Desktop/新建文件夹 (6)/03-迭代/v3.8/repo";
const pagePath = path.join(root, "index.html");
const embedPath = path.join(root, "tools/gate-doctor-embed.js");
const html = fs.readFileSync(pagePath, "utf8");
if (html.includes('id="ps-gate-doctor-38"')) {
  console.log("ALREADY INJECTED");
  process.exit(0);
}
const embed = fs.readFileSync(embedPath, "utf8");
const snippet = '<script id="ps-gate-doctor-38">\n' + embed + "\n</script>\n";
const at = html.lastIndexOf("</body>");
if (at < 0) throw new Error("no </body>");
const out = html.slice(0, at) + snippet + html.slice(at);
fs.writeFileSync(pagePath, out, "utf8");
const buf = fs.readFileSync(pagePath);
console.log(JSON.stringify({
  before: Buffer.byteLength(html, "utf8"),
  after: buf.length,
  added: buf.length - Buffer.byteLength(html, "utf8"),
  sha256: crypto.createHash("sha256").update(buf).digest("hex").toUpperCase(),
  embed: Buffer.byteLength(embed, "utf8")
}, null, 2));
