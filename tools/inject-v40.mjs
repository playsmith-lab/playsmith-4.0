import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

const root = "C:/Users/Administrator/Desktop/新建文件夹 (6)/03-迭代/v4.0/repo";
const pagePath = path.join(root, "index.html");
const embedPath = path.join(root, "tools/gate-doctor-embed.js");
const before = fs.readFileSync(pagePath);
let html = before.toString("utf8");
const embed = fs.readFileSync(embedPath, "utf8");
const snippet = '<script id="ps-gate-doctor-40">\n' + embed + "\n</script>\n";
const oldStart = (() => {
  const m = html.match(/<script id="ps-gate-doctor-(?:38|39|40)">/);
  return m ? m.index : -1;
})();
let out;
if (oldStart >= 0) {
  const oldEnd = html.indexOf("</script>", oldStart);
  if (oldEnd < 0) throw new Error("old script has no close");
  out = html.slice(0, oldStart) + snippet + html.slice(oldEnd + "</script>".length);
} else {
  const at = html.lastIndexOf("</body>");
  if (at < 0) throw new Error("no </body>");
  out = html.slice(0, at) + snippet + html.slice(at);
}
if (out.includes('id="ps-gate-doctor-39"') || out.includes('id="ps-gate-doctor-38"')) throw new Error("old script left");
fs.writeFileSync(pagePath, out, "utf8");
const buf = fs.readFileSync(pagePath);
console.log(JSON.stringify({
  before: before.length,
  after: buf.length,
  delta: buf.length - before.length,
  sha256: crypto.createHash("sha256").update(buf).digest("hex").toUpperCase(),
  embed: Buffer.byteLength(embed, "utf8"),
  blocks: (out.match(/id="ps-gate-doctor-40"/g) || []).length
}, null, 2));
