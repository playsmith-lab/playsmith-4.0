/**
 * Single-file export for the tower-defense genre.
 *
 * It inlines the spec and the adapter into the existing demo page, so the
 * exported artifact has no fetch, no module import and no external file.
 */
import fs from "node:fs";

const PAGE = fs.readFileSync(
  new URL("../examples/echo-defense/index.html", import.meta.url),
  "utf8",
);
const ADAPTER = fs.readFileSync(
  new URL("../examples/echo-defense/adapter.js", import.meta.url),
  "utf8",
);

export function renderSingleFile(spec) {
  const specJs = `window.TD_SPEC = ${JSON.stringify(spec, null, 2)};`;
  let html = PAGE.replace(
    '<script src="spec.js"></script>',
    `<script>\n${specJs}\n</script>`,
  ).replace(
    '<script src="adapter.js"></script>',
    `<script>\n${ADAPTER}\n</script>`,
  );
  html = html.replace(
    "<head>",
    `<head>\n<!-- PLAYSMITH 4.1-r2 single-file export · ${spec.meta.id} · seed ${spec.meta.seed} -->`,
  );
  return html;
}

export function auditSingleFile(html, spec) {
  return {
    noExternalScript: !/<script[^>]+src=/.test(html),
    hasAdapter: html.includes("PLAYSMITH_TD"),
    hasSpec: html.includes(`"id": "${spec.meta.id}"`) || html.includes(`"id":"${spec.meta.id}"`),
    hasCanvas: html.includes("<canvas"),
    bytes: Buffer.byteLength(html, "utf8"),
  };
}
