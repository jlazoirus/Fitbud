#!/usr/bin/env node
// REQ-434: correr las pruebas no deja capturas en el equipo de nadie. La evidencia pasa por
// capture()/captureData() (tests/e2e/helpers.js) y la guarda GitHub (capturas-web.yml).
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const specs = readdirSync(join(ROOT, "tests/e2e")).filter((name) => name.endsWith(".spec.js"));
const names = new Set();
for (const name of specs) {
  const source = readFileSync(join(ROOT, "tests/e2e", name), "utf8");
  for (const [pattern, reason] of [
    [/\.screenshot\(/, "usa capture() en vez de screenshot()"],
    [/writeFile|mkdirSync|\.saveAs\(/, "usa captureData() en vez de escribir archivos"],
    [/["'`](\/Users\/|\/home\/|\/tmp\/|work\/)/, "no escribas en una ruta del equipo"],
  ]) assert.doesNotMatch(source, pattern, `${name}: ${reason}`);
  for (const [, target] of source.matchAll(/capture(?:Data)?\((?:[^,`"']|"[^"]*")*?,? ?[`"']([^`"']+\.(?:png|json))[`"']/g)) {
    assert.ok(!names.has(target), `${name}: dos capturas se llaman ${target}`);
    names.add(target);
  }
}
const { capture, captureData } = await import("../tests/e2e/helpers.js");
const folder = mkdtempSync(join(tmpdir(), "capturas-")), taken = [];
const target = { screenshot: async (options) => taken.push(options) };
const previous = process.env.QA_ARCHIVE;
try {
  delete process.env.QA_ARCHIVE;
  await capture(target, "req/a.png"); captureData("req/a.json", {});
  assert.deepEqual(taken, [], "sin QA_ARCHIVE no se captura nada");
  process.env.QA_ARCHIVE = folder;
  await capture(target, "req/a.png", { fullPage: true }); captureData("req/a.json", { ok: 1 });
  assert.deepEqual(taken, [{ fullPage: true, path: join(folder, "req/a.png") }]);
  assert.ok(existsSync(join(folder, "req/a.json")));
} finally {
  if (previous === undefined) delete process.env.QA_ARCHIVE; else process.env.QA_ARCHIVE = previous;
  rmSync(folder, { recursive: true, force: true });
}
const workflow = readFileSync(join(ROOT, ".github/workflows/capturas-web.yml"), "utf8");
assert.match(workflow, /QA_ARCHIVE:/); assert.match(workflow, /upload-artifact@[0-9a-f]{40}/);
console.log(`REQ-434 capturas fuera del equipo — OK (${names.size} nombres de captura)`);
