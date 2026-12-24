import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { transformReply } from "../client/references";
import { plot } from "../client/native/plot";
import { buttonValue, charts, parseRows, interpolate, nativeReply, valuesFor } from "../client/native/model";
import { CardStore } from "../server/cards";

const start = '前文\n\n```chathtml-ui\n{"type":"slider","id":"n","label":"人数","min":5,"max":50,"value":20}';
const metric = '{"type":"metric","label":"月费","value":"{{100 + n * 7}}"}';
function read(text: string, phase: "streaming" | "complete" = "streaming") {
  const result = transformReply(text, phase, "msg")!.items;
  assert.equal(result.length, 1);
  assert.equal(result[0].kind, "native");
  return nativeReply.parse(result[0].data);
}

test("a completed line is interactive before closure and later blocks use the same edits", () => {
  const first = read(start);
  assert.equal(first.parts[0].kind, "markdown");
  const second = start + "\n```\n\n中间\n\n```chathtml-ui\n";
  for (let i = 0; i < metric.length; i++) {
    const reply = read(second + metric.slice(0, i));
    const rows = parseRows(reply.parts);
    assert.equal(rows[0][0].type, "slider");
    assert.equal(rows[1].length, 0);
    assert.equal(reply.messageId, first.messageId);
  }
  const done = read(second + metric + "\n```\n\n结尾", "complete");
  const rows = parseRows(done.parts);
  assert.equal(rows[1][0].type, "metric");
  assert.equal(valuesFor(rows, {}).n, 20);
  assert.equal(interpolate("{{100+n*7}} 元", valuesFor(rows, { n: 30 })), "310 元");
  assert.equal(done.parts.at(-1)?.kind, "markdown");
});

test("only top-level native fences render and bad records do not erase earlier controls", () => {
  for (const text of [
    "````md\n" + start + "\n```\n````",
    "> ```chathtml-ui\n> {}\n> ```",
    "    ```chathtml-ui\n    {}",
  ])
    assert.equal(transformReply(text, "streaming"), undefined);
  const mixed =
    start + '\n{"type":"script"}\n{\n```\n\n::chathtml{"id":"x","version":1,"key":"' + "a".repeat(64) + '"}';
  const parts = read(mixed, "complete").parts;
  assert.equal(parts.at(-1)?.kind, "card");
  assert.deepEqual(
    parseRows(parts)[0].map((row) => row.type),
    ["slider", "error", "error"]
  );
  assert.deepEqual(
    parseRows(read(start + "\n{", "complete").parts)[0].map((row) => row.type),
    ["slider", "error"]
  );
});

test("formulas only resolve scalar fields and bounded arithmetic", () => {
  assert.equal(
    interpolate("{{(n-1)*5/2}} {{flag ? 12 : 9}} {{title}}", { n: 4, flag: true, title: "abc" }),
    "7.5 12 abc"
  );
  for (const expr of ["1/0", "constructor", "toString", "n.x", "alert(1)", "n = 20", "1+".repeat(500) + "1"])
    assert.equal(interpolate("{{" + expr + "}}", { n: 4 }), "—");
});

test("a native message gets one durable identity across mounts, independent of other replies", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "chathtml-native-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new CardStore(root);
  const [a, b] = await Promise.all([store.native("agent", "msg"), store.native("agent", "msg")]);
  assert.deepEqual(a, b);
  await store.save("agent", a, { privateContent: { n: 25 } });
  assert.deepEqual(await new CardStore(root).native("agent", "msg"), a);
  assert.deepEqual((await store.read("agent", b)).state?.privateContent, { n: 25 });
  assert.equal((await store.modelState("agent", a.id))?.modelContent, null);
  assert.notEqual((await store.native("agent", "msg2")).id, a.id);
  await assert.rejects(store.read("other", a));
});

test("native plots fit the host SVG limit and never embed data as markup", () => {
  for (const kind of charts) {
    const sample =
      kind === "sankey"
        ? [
            ["<A>", "B", 5],
            ["B", "C", 8],
          ]
        : kind === "heatmap"
        ? [
            ["<A>", "West", 4],
            ["B", "East", 2],
          ]
        : kind === "boxPlot"
        ? [["<A>", 1, 2, 3, 4, 5]]
        : kind === "scatter"
        ? [
            [0, 5],
            [9, 2],
          ]
        : [
            ["<A>", 5],
            ["B", 8],
          ];
    const view = plot(kind, sample, ["#336699", "#035"], "#ddd", 10);
    assert.match(view.svg, /<(path|rect|circle) /, kind);
    assert.doesNotMatch(view.svg, /NaN|undefined|Infinity|<A>/, kind);
    assert.ok(view.labels.length > 0, kind);
    assert.ok(Buffer.byteLength(view.svg) < 65536);
  }
  assert.deepEqual(
    plot(
      "waterfall",
      [
        ["增", 5],
        ["减", -2],
      ],
      ["#fff"],
      "#ddd",
      10
    ).labels,
    ["起点 · 10", "增 · +5", "减 · -2", "合计 · 13"]
  );
});

test("choices support conditional content and invalid arithmetic remains unavailable", () => {
  assert.equal(interpolate("{{period == '年付' ? 12 : 1}}", { period: "年付" }), "12");
  assert.equal(interpolate("{{period == '年付'}}", { period: "月付" }), "0");
  assert.equal(interpolate("{{(1/0)>0}}", {}), "—");
  assert.equal(interpolate("{{missing ? 1 : 2}}", {}), "—");
});

test("later complete rows cannot corrupt the type of an existing field", () => {
  const parts = read(start + '\n{"type":"input","label":"重复","id":"n"}\n```', "complete").parts;
  assert.deepEqual(
    parseRows(parts)[0].map((row) => row.type),
    ["slider", "error"]
  );
});

test("chart labels and values match their category order and raw histogram bins", () => {
  assert.deepEqual(
    plot(
      "leaderboard",
      [
        ["甲", 1],
        ["乙", 5],
      ],
      ["#333"],
      "#ccc"
    ).labels,
    ["乙 · 5", "甲 · 1"]
  );
  assert.deepEqual(plot("histogram", [[0], [1], [3], [4]], ["#333"], "#ccc").labels, ["0–2 · 2", "2–4 · 2"]);
  assert.throws(() =>
    plot(
      "pie",
      [
        ["甲", 1],
        ["乙", -1],
      ],
      ["#333"],
      "#ccc"
    )
  );
  assert.throws(() => plot("scatter", [[1, 2, 3]], ["#333"], "#ccc"));
});

test("a completed component after blank lines stays available", () => {
  const parts = read(start + "\n".repeat(260) + metric).parts;
  assert.deepEqual(
    parseRows(parts)[0].map((row) => row.type),
    ["slider", "metric"]
  );
});

test("native input and button can update a local field before the reply ends", () => {
  const lines = [
    { type: "input", id: "query", label: "Search", placeholder: "关键词" },
    { type: "button", label: "清空", target: "query", value: "", variant: "ghost" },
    { type: "button", label: "Add one", target: "n", value: "{{n+1}}", variant: "primary" },
    { type: "button", label: "Missing", target: "missing", value: 1 },
    { type: "button", label: "Invalid", target: "n", value: "oops" },
  ];
  const rows = parseRows(read(start + "\n" + lines.map((x) => JSON.stringify(x)).join("\n")).parts)[0];
  assert.deepEqual(
    rows.map((r) => r.type),
    ["slider", "input", "button", "button", "button", "button"]
  );
  assert.equal(rows[1].type === "input" && rows[1].placeholder, "关键词");
  const values = { n: 20, query: "hello" };
  const outputs = rows.slice(2).map((row) => row.type === "button" && buttonValue(row, rows, values));
  assert.deepEqual(outputs, ["", 21, undefined, undefined]);
  assert.equal(rows[3].type === "button" && buttonValue(rows[3], rows, { n: 50 }), undefined);
});

test("Markdown ChatHTML regions stream independently of prose and normal JSX examples", () => {
  const code =
    'const [n,set] = useValue("guests",4)\nreturn <Slider label="Guests" min={1} max={12} value={n} onChange={set}/>';
  const start = "试算\n\n```chathtml\n" + code;
  assert.equal(transformReply("```jsx\n" + code + "\n```", "complete"), undefined);
  assert.equal(transformReply("> ```chathtml\n> return <Text>test</Text>\n> ```", "complete"), undefined);
  assert.deepEqual(read(start.replace("```chathtml", "```openblocks")).parts, read(start).parts);
  assert.deepEqual(read(start).parts.at(-1), { kind: "jsx", data: { source: code, pending: true } });
  const end =
    start +
    '\n```\n\n另一个区域\n\n```chathtml\nconst [n]=useValue("guests",4)\nreturn <Metric label="Slices" value={2*n}/>\n```';
  assert.deepEqual(
    read(end, "complete").parts.map((p) => p.kind),
    ["markdown", "jsx", "markdown", "jsx"]
  );
});
