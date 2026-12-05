import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const template = fs.readFileSync(path.join(here, "index.template.html"), "utf8");
const good = fs.readFileSync(path.join(here, "fixtures", "trace-100.json"), "utf8");
const fail = fs.readFileSync(path.join(here, "fixtures", "trace-fail.json"), "utf8");

function safeJson(text) {
  return text.replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

const out = template
  .replace("__SAMPLE_100__", safeJson(good))
  .replace("__SAMPLE_FAIL__", safeJson(fail));

if (out.includes("__SAMPLE_")) throw new Error("placeholder left in output");
fs.writeFileSync(path.join(here, "index.html"), out, "utf8");
console.log(JSON.stringify({ out: path.join(here, "index.html"), bytes: Buffer.byteLength(out) }));
