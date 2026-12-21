import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { test } from "node:test";
import { addVisualizeRuntime } from "../server/visualize-runtime";
import { buildDocument, frameTheme } from "../client/document";

const resources = resolve("skills/visualize");
const read = (path: string) => readFile(resolve(resources, path), "utf8");

test("assembles the original template with only the local resources a card uses", async () => {
  const { html: plain } = await addVisualizeRuntime("<section>Plain card</section>", read, resolve("."));
  assert.match(plain, /--viz-series-1/);
  const init = await readFile("server/init.css", "utf8");
  assert.ok(plain.indexOf(init) >= 0 && plain.indexOf(init) < plain.indexOf("<section>"));
  const native = await addVisualizeRuntime("<button>Save</button>", undefined, resolve("."));
  assert.equal(native.html, `<style>${init}</style><button>Save</button>`);
  assert.doesNotMatch(plain, /floating-ui|globalThis\.lucide|customElements\.define|https:\/\/unpkg\.com/);

  const fragment = '<section><nav class="nav" role="tablist"></nav><button data-tooltip="Date"><i data-lucide="calendar"></i></button><viz-calendar></viz-calendar></section>';
  const { html: rendered } = await addVisualizeRuntime(fragment, read, resolve("."));
  assert.match(rendered, /FloatingUICore/);
  assert.match(rendered, /FloatingUIDOM/);
  assert.match(rendered, /globalThis\.lucide\?\.createIcons/);
  assert.match(rendered, /id="codex-visualization-tabs"/);
  assert.match(rendered, /customElements\.define\("viz-calendar"/);
  assert.ok(rendered.indexOf('customElements.define("viz-calendar"') < rendered.indexOf(fragment));
  assert.ok(rendered.indexOf(fragment) < rendered.indexOf('id="codex-visualization-tabs"'));
  assert.doesNotMatch(rendered, /https:\/\/unpkg\.com|<script[^>]*\ssrc=/i);

  const doc = buildDocument(rendered, null, true, true,
    frameTheme({ colors: { surface0: "#ffffff" } } as Parameters<typeof frameTheme>[0]));
  assert.ok(doc.indexOf('Object.defineProperty(window, "ChatHTML"') < doc.indexOf(fragment));
});

test("accepts only an export-compatible embedded JSON declaration", async () => {
  const assemble = (header: string) => addVisualizeRuntime(header + "<div>Card</div>", read, resolve("."));
  const declaration = '{"sample":{"type":"json","value":"\\u003c5"}}';
  const wrap = (value: string) => "<!-- vis-bindings\n" + value + "\n-->\n";
  assert.deepEqual((await assemble(wrap(declaration))).bindings, { sample: { type: "json", value: "<5" } });
  await assert.rejects(assemble("<!-- vis-bindings\n" + declaration + "-->"), /declaration/);
  await assert.rejects(assemble(wrap(declaration.replace("sample", "constructor"))), /declaration/);
  await assert.rejects(assemble(wrap(declaration.replace("\\u003c5", "<5"))), /declaration/);
  await assert.rejects(assemble(wrap(declaration.replace("\\u003c5", "测".repeat(11_000)))), /declaration/);
});

test("loads mountChart before local chart code without a network import", async () => {
  const fragment = '<div id="root"></div><script type="module">mountChart(document.querySelector("#root"), window.config)</script>';
  const { html } = await addVisualizeRuntime(fragment, read, resolve("."));
  const runtime = html.match(/<script id="chathtml-charts">([\s\S]*?)<\/script>/);
  assert.ok(runtime && html.indexOf(runtime[0]) < html.indexOf(fragment));
  assert.doesNotThrow(() => new Function(runtime[1]));
  assert.doesNotMatch(runtime[1], /import\s*\(|https:\/\//);
});
