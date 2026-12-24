import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBlock, renderBlock } from "../client/native/jsx";
import type { Values } from "../client/native/model";

const evaluate = (source: string, values: Values = {}, region = 0, pending = false) =>
  renderBlock(parseBlock(source, pending), region, values);
const slider =
  'const [n,set] = useValue("guests",4)\nreturn <Slider label="Guests" min={1} max={12} value={n} onChange={set}/>';
test("ChatHTML JSX binds a slider to a later Markdown region and a button", () => {
  const shared: Values = {};
  const first = evaluate(slider, shared);
  assert.ok(first?.type === "slider");
  assert.equal(first.value, 4);
  shared[first.id] = 7;
  const second = evaluate(
    'const [count]=useValue("guests",4)\nconst total=count*2; return <Metric label="Slices" value={total}/>',
    shared,
    1
  );
  assert.ok(second?.type === "metric");
  assert.equal(second.value, 14);
  const button = evaluate(
    'const [n,set]=useValue("guests",4);return <Button onClick={()=>set(n+1)}>Add</Button>',
    shared,
    2
  );
  assert.ok(button?.type === "button");
  assert.deepEqual([button.target, button.value, button.label], [first.id, 8, "Add"]);
});
test("an unfinished JSX sibling keeps complete controls rendered, including multiline tags", () => {
  const body = slider.replace("return <", "return (\n<Stack><Row><").replace(" onChange", "\n onChange") + "</Row>";
  const rest = '<Metric label="总数" value={2*n}/></Stack>)';
  for (let n = 0; n <= rest.length; n++) {
    const result = evaluate(body + rest.slice(0, n), {}, 0, true);
    assert.ok(
      result?.type === "layout" &&
        result.children[0]?.type === "layout" &&
        result.children[0].children[0].type === "slider",
      String(n)
    );
  }
  assert.equal(evaluate(body + "<Metric")?.type, "error");
});
test("local JSX state is scoped to one block and user strings remain literal", () => {
  const s = 'const [name,set]=useState("初始值");return <Input label="团队" value={name} onChange={set}/>';
  const first = evaluate(s);
  assert.ok(first?.type === "input");
  const values = { [first.id]: "{{n}}" };
  const next = evaluate(s, values, 1);
  assert.ok(next?.type === "input");
  assert.equal(next.value, "初始值");
  const text = evaluate('const [name]=useState("初始值");return <Text>名称：{name}</Text>', values);
  assert.ok(text?.type === "text");
  assert.equal(text.text, "名称：{{n}}");
});
test("JSX only accepts bounded local computations and allowlisted elements", () => {
  for (const code of [
    "return <script/>",
    "return <Text>{globalThis.location}</Text>",
    'return <Button onClick={()=>fetch("x")}>Go</Button>',
    "return <Text>{({}).constructor}</Text>",
    "while(true){};return <Text>ok</Text>",
    "return <Text {...props}/>",
    "return <Text>{Math.random()}</Text>",
    "return <Stack>" + "<Divider/>".repeat(100) + "</Stack>",
  ]) {
    assert.equal(evaluate(code)?.type, "error", code);
  }
});

test("JSX preserves working controls when a calculation has no result", () => {
  const result = evaluate(
    'const [n,set]=useState(0);return <Stack><Slider label="n" value={n} onChange={set} min={0} max={10}/><Metric label="X" value={10/n}/></Stack>'
  );
  assert.ok(result?.type === "layout");
  assert.deepEqual(
    result.children.map((n) => n.type),
    ["slider", "error"]
  );
});
test("JSX uses checked, conditional text, arrays and formatted numbers", () => {
  const result = evaluate(
    'const [ok,toggle]=useState(true);const price=1.5;return <><Switch label="启用" checked={ok} onChange={toggle}/>{ok && <Text>{price.toFixed(2)} 元</Text>}<Chart label="图表" kind="bar" labels={["A","B"]} data={[price,2*price]}/></>'
  );
  assert.ok(result?.type === "layout");
  const [toggle, text, chart] = result.children;
  assert.ok(toggle.type === "switch" && toggle.value);
  assert.ok(text.type === "text" && text.text === "1.50 元");
  assert.ok(chart.type === "chart");
  assert.deepEqual(chart.rows, [
    ["A", 1.5],
    ["B", 3],
  ]);
});
