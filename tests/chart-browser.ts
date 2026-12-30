// NODE_PATH=<directory containing playwright-core> CHROMIUM=<optional executable> tsx tests/chart-browser.ts
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { CardStore } from "../server/cards";
import { loadSkill } from "../server/skill";
import { visualizeInventory } from "../server/visualize";
import { addVisualizeRuntime } from "../server/visualize-runtime";
import { buildDocument, frameTheme } from "../client/document";
import type { SingleChart, StandardChartSpec } from "../skills/visualize/charts/public-api";

const categories = { category: "stage", value: "sales" };
const specs: StandardChartSpec[] = [
  { type: "line", x: "month", y: "sales", uncertainty: { style: "band", lower: "low", upper: "high" },
    referenceLines: [{ axis: "y", value: 12, label: "Goal" }],
    annotations: [{ kind: "point", id: "a", at: 1, field: "sales", label: "Launch" }] },
  { type: "area", x: "month", y: "sales" },
  { type: "stackedArea", x: "month", y: ["sales", "returns"] },
  { type: "bar", x: "stage", y: "sales" },
  { type: "horizontalBar", y: "stage", x: "sales" },
  { type: "stackedBar", x: "stage", y: ["sales", "returns"] },
  { type: "horizontalStackedBar", y: "stage", x: ["sales", "returns"] },
  { type: "stackedBar100", x: "stage", y: ["sales", "returns"] },
  { type: "horizontalStackedBar100", y: "stage", x: ["sales", "returns"] },
  { type: "sparkline", x: "month", y: "sales" },
  { type: "scatter", x: "month", y: "sales", fit: "linear" },
  { type: "pie", ...categories, centerValue: 43 },
  { type: "histogram", input: "raw", x: "sales" },
  { type: "waterfall", x: "stage", y: "delta", beginning: 10, ending: 18 },
  { type: "heatmap", x: "stage", y: "region", value: "sales", showValues: true },
  { type: "leaderboard", ...categories },
  { type: "rankedList", ...categories },
  { type: "funnel", ...categories },
  { type: "boxPlot", x: "region", y: "sales" },
  { type: "sankey", stages: ["stage", "region"], value: "sales" },
];
const charts: SingleChart[] = specs.map(spec => ({
  id: spec.type, title: spec.type, spec,
  columns: ["month", "stage", "sales", "low", "high", "returns", "delta", "region"],
  rows: [[1, "Open", 20, 18, 21, 3, 5, "North"], [2, "Check", 15, 11, 16, 6, -2, "South"],
    [3, "Done", 8, 6, 10, 2, 5, "North"]],
}));
function theme(dark: boolean) {
  return frameTheme({ colors: { surface0: dark ? "#181818" : "#ffffff",
    accent: dark ? "#cba6f7" : "#20744a", accentForeground: dark ? "#181818" : "#ffffff",
    surface1: dark ? "#242424" : "#fafafa", surface2: dark ? "#343434" : "#eeeeee",
    border: dark ? "#444444" : "#dedede", foregroundMuted: dark ? "#cccccc" : "#545454",
    foreground: dark ? "#ffffff" : "#181818" } } as Parameters<typeof frameTheme>[0]);
}

async function main() {
  const evidence = await mkdtemp(resolve(tmpdir(), "chathtml-charts-"));
  console.log(evidence);
  const { chromium } = require("playwright-core");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const page = await browser.newPage({ offline: true, hasTouch: true, viewport: { width: 960, height: 1200 } });
    page.setDefaultTimeout(3500);
    const errors: string[] = [];
    page.on("pageerror", (error: Error) => errors.push(error.message));
    page.on("request", (request: {url(): string}) => errors.push(request.url()));
    const skill = await loadSkill(resolve("."), visualizeInventory);
    assert.ok(skill);
    const example = (await skill.read("charts/instructions.md")).split("```html")[1].split("```")[0];
    const fragment = charts.map(chart => `
      <section data-viz-composition id="${chart.id}">
        <div data-viz-container></div>
        <script type="application/json" data-viz-chart>${JSON.stringify(chart)}</script>
      </section>`).join("") + `
      <div id="actions">
        <button>Save</button><button class="btn btn-primary">Confirm</button>
        <button class="btn" aria-pressed="true">Selected</button>
        <label class="form-check form-switch"><input class="form-check-input" type="checkbox" checked>Enabled</label>
        <input class="form-range" type="range" aria-label="Amount">
        <button class="btn">Cancel</button>
      </div>
      <button id="filter">First two months</button><output id="total"></output>
      <script>
        window.available = typeof mountChart;
        window.plots = Array.from(document.querySelectorAll("section"), section =>
          mountChart(section.querySelector("div"), JSON.parse(section.querySelector("script").textContent)));
        document.getElementById("filter").onclick = () => {
          for (const plot of plots.slice(0, 2)) plot.config = {...plot.config, rows: plot.config.rows.slice(0, 2)};
          document.getElementById("total").value = plots[0].config.rows.reduce((sum, row) => sum + row[2], 0);
        };
      </script>` + example;
    const store = new CardStore(evidence);
    const reference = await store.register("offline", { html: fragment });
    const snapshot = await store.read("offline", reference);
    const { html } = await addVisualizeRuntime(snapshot.html, skill.resource, resolve("."));
    const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">`;
    const doc = policy + "<style>body{background:var(--background)}</style>" + buildDocument(html, null, true, true, theme(false));
    await page.setContent('<style>body{margin:0} iframe{border:0;width:100%;height:1200px}</style><iframe sandbox="allow-scripts"></iframe>');
    await page.evaluate("document.querySelector('iframe').srcdoc = " + JSON.stringify(doc));
    const frame = page.frames()[1];
    await frame.waitForSelector("#sankey", { state: "attached" });
    await frame.locator("#monthly-usage svg").waitFor();
    assert.equal(await frame.evaluate("window.available"), "function");
    assert.equal(await page.evaluate("typeof window.mountChart"), "undefined");
    assert.equal(await frame.evaluate("self.origin"), "null");
    await page.evaluate(`window.scrollRequests = 0;
      window.addEventListener("message", ({ data }) => {
        if (data?.channel === "chathtml" && data.type === "scroll-up") scrollRequests++;
      });`);
    const waitForScroll = (y: number) => frame.waitForFunction(
      (top: number) => (globalThis as unknown as { scrollY: number }).scrollY === top, y);
    await page.mouse.move(180, 180);
    await page.mouse.wheel(0, 160);
    await waitForScroll(160);
    await page.mouse.wheel(0, -60);
    await waitForScroll(100);
    assert.equal(await page.evaluate("scrollRequests"), 0);
    await frame.evaluate("scrollTo(0, 0)");
    await waitForScroll(0);
    await page.evaluate("document.body.style.paddingTop = '120px'; scrollTo(0, 120)");
    await page.waitForFunction("scrollY === 120");
    await page.evaluate(`window.addEventListener("scroll", function record() {
      if (scrollY >= 120) return;
      window.requestsAtScroll = scrollRequests;
      window.removeEventListener("scroll", record);
    });`);
    await page.mouse.wheel(0, -60);
    await page.waitForFunction("scrollY === 60 && window.requestsAtScroll !== undefined");
    assert.equal(await page.evaluate("window.requestsAtScroll"), 1);
    await page.evaluate("document.body.style.paddingTop = ''");
    const panel = frame.locator("#line");
    const update = async (config: unknown) => frame.evaluate(`plots[0].config = ${JSON.stringify(config)}; void 0`);
    async function checkBounds() {
      const bounds = await frame.evaluate(`plots.flatMap(plot => [...plot.shadowRoot.querySelectorAll('svg')].map(svg => {
        const box = svg.getBBox();
        return [svg.getAttribute("aria-label"), box.x, box.x + box.width, svg.clientWidth];
      }))`);
      for (const [title, left, right, width] of bounds)
        assert.ok(left >= -1 && right <= width + 1, `${title}: ${left}–${right} exceeds ${width}px`);
    }
    for (const dark of [false, true]) {
      const width = dark ? 320 : 960;
      await page.setViewportSize({ width, height: 1200 });
      const message = { channel: "chathtml-host", type: "theme", appearance: theme(dark) };
      await page.evaluate(`frames[0].postMessage(${JSON.stringify(message)}, '*')`);
      await frame.waitForSelector(`html[data-theme="${message.appearance.theme}"]`);
      const accent = dark ? "rgb(203, 166, 247)" : "rgb(32, 116, 74)";
      const ink = dark ? "rgb(24, 24, 24)" : "rgb(255, 255, 255)";
      await frame.evaluate('Promise.all(document.querySelector("#actions .form-check-input").getAnimations().map(a => a.finished)).then(() => {})');
      const colors = await frame.evaluate(`Array.from(document.querySelectorAll("#actions button, #actions input"),
        el => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])`);
      assert.deepEqual(colors.slice(0, 3), [[accent, ink], [accent, ink], [accent, ink]]);
      assert.equal(colors[3][0], accent);
      assert.equal(colors[4][1], accent);
      assert.equal(colors[5][0], dark ? "rgb(36, 36, 36)" : "rgb(250, 250, 250)");
      await frame.waitForFunction("plots.every(p => p.shadowRoot.querySelector('svg,[role=alert]'))");
      for (const chart of charts) {
        const panel = frame.locator("#" + chart.id);
        assert.equal(await panel.locator("[role=alert]").count(), 0, chart.id + " " + await panel.locator("main").innerText());
        assert.ok(await panel.locator("svg [data-tip]").count(), chart.id);
        assert.ok(await panel.evaluate((el: {scrollWidth: number; clientWidth: number}) => el.scrollWidth <= el.clientWidth + 1), chart.id);
        await panel.screenshot({ path: resolve(evidence, chart.id + "-" + width + ".png") });
      }
      await checkBounds();
      const bar: SingleChart = { id: "bar", title: "Sales < & >", spec: specs[3],
        rows: [{ stage: "East", sales: 179 }, { stage: "West", sales: 58 }] };
      for (const count of [2, 3]) {
        await update({ charts: [bar, charts[11], charts[0]].slice(0, count) });
        assert.equal(await panel.locator("svg").count(), count);
        assert.ok((await panel.locator("main").innerText()).includes(bar.title));
        await checkBounds();
        await panel.screenshot({ path: resolve(evidence, "comparison-" + count + "-" + width + ".png") });
      }
      await update(charts[0]);
      console.log(width, "px", charts.map(chart => chart.id).join(", "));
    }
    for (const chart of charts) {
      const section = frame.locator("#" + chart.id);
      const mark = section.locator("svg [data-tip]").first();
      await mark.focus();
      const tooltip = section.locator("[role=tooltip]");
      assert.ok(await tooltip.isVisible(), chart.id);
      assert.ok((await tooltip.innerText()).trim(), chart.id);
      await mark.press("Escape");
      assert.equal(await tooltip.isVisible(), false, chart.id);
    }
    const funnel = frame.locator("#funnel");
    await funnel.locator("[data-tip]").nth(1).tap();
    assert.match(await funnel.locator("[role=tooltip]").innerText(), /75%/);
    await page.keyboard.press("Escape");
    assert.equal(await funnel.locator("[role=tooltip]").isVisible(), false);
    await frame.locator("#filter").click();
    assert.equal(await frame.locator("#total").innerText(), "35");
    for (const id of ["line", "area"])
      assert.equal(await frame.locator("#" + id + " [data-tip]").count(), 2);
    const pie = frame.locator("#pie");
    const first = pie.locator("svg [data-tip]").first();
    await first.hover({ position: { x: 104, y: 125 } });
    const popup = pie.locator("[role=tooltip]");
    await popup.waitFor();
    assert.match(await popup.innerText(), /20/);
    await pie.screenshot({ path: resolve(evidence, "tooltip.png") });
    await first.focus();
    await first.press("Escape");
    assert.equal(await popup.isVisible(), false);
    const toggle = pie.locator("nav button").first();
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-pressed"), "false");
    assert.equal(await pie.locator("svg [data-tip]").count(), 2);
    await pie.screenshot({ path: resolve(evidence, "legend.png") });
    await toggle.click();
    assert.equal(await pie.locator("svg [data-tip]").count(), 3);
    const line = charts[0];
    const long = { id: "parts", title: "Parts", spec: {
      type: "stackedBar100", x: "period", y: "amount", series: "item" },
      rows: [{ period: "Q1", item: "A", amount: 3 }, { period: "Q1", item: "B", amount: 1 }] };
    await update(long);
    const values = panel.locator("svg [data-tip]").first();
    await values.focus();
    assert.match(await panel.locator("[role=tooltip]").innerText(), /75%/);
    await panel.locator("nav button").first().click();
    await values.focus();
    assert.match(await panel.locator("[role=tooltip]").innerText(), /100%/);
    await update({ ...long, spec: { type: "histogram", input: "binned", binLayout: "proportional",
      x: { lower: "a", upper: "b", label: "range" }, y: "count", statistic: "density" },
      rows: [{ a: 0, b: 1, range: "[0,1)", count: 2 }, { a: 1, b: 3, range: "[1,3]", count: 8 }] });
    await values.focus();
    assert.match(await panel.locator("[role=tooltip]").innerText(), /density: 0[.,]2/);
    await update({ ...long, spec: { type: "scatter", x: "a", y: "b" },
      rows: Array.from({length: 40}, (_, b) => ({a: 1, b})) });
    await values.focus();
    assert.ok(await panel.locator("[role=tooltip]").evaluate((el: {scrollHeight: number; clientHeight: number}) => el.scrollHeight > el.clientHeight));
    await values.press("ArrowDown");
    assert.ok(await panel.locator("[role=tooltip]").evaluate((el: {scrollTop: number}) => el.scrollTop > 0));
    await update({ ...line, rows: [] });
    assert.match(await panel.locator("main").innerText(), /No data/);
    for (const [locale, expected] of [["zh-CN","暂无数据"],["en","No data"]]) {
      const appearance = { ...theme(true), locale };
      await page.evaluate(`frames[0].postMessage(${JSON.stringify({ channel: "chathtml-host", type: "theme", appearance })}, '*')`);
      await frame.waitForSelector(`html[lang="${locale}"]`);
      assert.ok((await panel.locator("main").innerText()).includes(expected), expected);
    }
    await panel.screenshot({ path: resolve(evidence, "empty.png") });
    await frame.evaluate("window.chartErrors = []; window.addEventListener('error', e => chartErrors.push(e.message))");
    for (const invalid of [{ charts: [line, line] }, { ...line, rows: [[1]] },
      { ...line, columns: ["x".repeat(1200)], rows: Array(2000).fill([0]), spec: { type: "histogram", input: "raw", x: "x".repeat(1200) } },
      { ...line, rows: Array(2001).fill(line.rows[0]) }, { ...line, height: 119 },
      { ...line, spec: { type: "unknown" } }, { ...line, columns: ["__proto__"], rows: [[1]] }]) {
      await update(invalid);
      const alert = panel.locator("[role=alert]");
      assert.equal(await alert.count(), 1);
      assert.equal(await frame.evaluate("chartErrors.shift()"), await alert.innerText());
    }
    await panel.screenshot({ path: resolve(evidence, "error.png") });
    await update(line);
    assert.equal(await panel.locator("svg").count(), 1);
    await frame.evaluate("plots[0].config.title = 'mutation'");
    assert.equal(await panel.locator("strong").innerText(), "line");
    assert.deepEqual(errors, []);
    console.log("Comparison, updates, legend, tooltip, empty, errors, recovery and offline isolation passed");
  } finally {
    await browser.close();
  }
}
main();
