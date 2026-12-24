const cartesianTypes = new Set(["line", "area", "stackedArea", "sparkline", "scatter", "bar",
  "horizontalBar", "stackedBar", "horizontalStackedBar", "stackedBar100", "horizontalStackedBar100"]);
const otherTypes = new Set(["pie", "histogram", "waterfall", "heatmap", "leaderboard", "rankedList",
  "funnel", "boxPlot", "sankey"]);
const validName = key => typeof key === "string" && key.trim() &&
  !["__proto__", "constructor", "prototype"].includes(key);
const scalar = value => value === null || typeof value === "string" || typeof value === "boolean" || Number.isFinite(value);
const record = value => value && typeof value === "object" && !Array.isArray(value);
const digit = n => Number.isInteger(n) && n >= 0 && n <= 15;

function checkSize(config, copies = 1) {
  if (new TextEncoder().encode(JSON.stringify(config)).length * copies > 2 * 1024 * 1024)
    throw Error("Chart exceeds 2 MB");
}

function normalize(config) {
  const { id, title, description, summary, spec, columns, rows, height, showHeader } = config;
  if (![id, title].every(s => typeof s === "string" && s.trim() && s.length <= 1000) ||
      ![description, summary].every(s => s == null || typeof s === "string" && s.length <= 10000) ||
      height != null && !(Number.isFinite(height) && height >= 120 && height <= 800) ||
      showHeader !== undefined && typeof showHeader !== "boolean" ||
      Object.keys(config).some(k => !["id","title","spec","columns","rows","description","summary","height","showHeader"].includes(k)))
    throw Error("Invalid chart configuration");
  if (!record(spec) || !(cartesianTypes.has(spec.type) || otherTypes.has(spec.type)))
    throw Error("Unsupported chart type");
  if (!Array.isArray(rows) || rows.length > 2000) throw Error("Expected up to 2,000 rows");
  checkSize(config);
  if (columns !== undefined && (!Array.isArray(columns) || !columns.length ||
      !columns.every(validName) || new Set(columns).size !== columns.length)) throw Error("Invalid columns");
  // Repeated keys alone can exceed the limit before tuple expansion.
  if (columns) checkSize(columns, rows.length);
  const data = rows.map(row => {
    if (columns) {
      if (!Array.isArray(row) || row.length !== columns.length) throw Error("Invalid row width");
      row = Object.fromEntries(columns.map((key, i) => [key, row[i]]));
    }
    if (!record(row) || !Object.keys(row).every(validName) || !Object.values(row).every(scalar))
      throw Error("Invalid data row");
    return row;
  });
  if (columns) checkSize({ ...config, columns: undefined, rows: data });
  const { colors, valueDecimals, valueFormat, currency } = spec;
  if (colors !== undefined && (!record(colors) || Object.keys(colors).length > 40 ||
      Object.entries(colors).some(([key, c]) => !key.trim() || key.length > 160 || typeof c !== "string" ||
        !/^(#[a-fA-F0-9]{3}([a-fA-F0-9]{3})?|var\(--(chart-[1-8]|positive|negative|secondary|text)\))$/.test(c))))
    throw Error("Invalid chart colors");
  if (valueDecimals !== undefined && !digit(valueDecimals)) throw Error("Invalid precision");
  if (valueFormat !== undefined) {
    const { style, minimumFractionDigits: min = 0, maximumFractionDigits: max = 15 } = valueFormat;
    if (!["percent", "decimal", "currency"].includes(style) ||
        (style === "currency" ? !/^[a-z]{3}$/i.test(valueFormat.currency ?? "") : "currency" in valueFormat) ||
        !digit(min) || !digit(max) || min > max || currency !== undefined || valueDecimals !== undefined ||
        Object.keys(valueFormat).some(k => !["style","currency","minimumFractionDigits","maximumFractionDigits"].includes(k)))
      throw Error("Invalid value format");
  }
  return data;
}

const style = `
:host { display:block; min-width:0; color:var(--foreground); font:inherit }
main {
  --text:var(--foreground); --secondary:var(--muted-foreground); --grid:var(--border); --bg:var(--background);
  --positive:light-dark(#148046,#58cb89); --negative:light-dark(#ce3535,#ff8282);
  --chart-1:var(--viz-series-1); --chart-2:var(--viz-series-2); --chart-3:var(--viz-series-3);
  --chart-4:var(--viz-series-4); --chart-5:var(--viz-series-5); --chart-6:var(--viz-series-6);
  --chart-7:light-dark(#ac7120,#f5c367); --chart-8:light-dark(#617489,#9bb1cb);
  display:grid; gap:16px; grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));
}
section { min-width:0; position:relative; overflow-wrap:anywhere }
strong { display:block; font-weight:600 }
small { display:block; color:var(--secondary); font-size:.88em }
svg { display:block; font-size:11px; fill:var(--secondary); overflow:hidden }
[data-tip] { cursor:crosshair }
[data-tip]:focus-visible { outline:2px solid var(--text) }
nav { display:flex; flex-wrap:wrap; justify-content:center; gap:4px 12px }
button { background:none; border:none; color:inherit; font:inherit; font-size:.88em; cursor:pointer; padding:4px; max-width:100% }
button[aria-pressed=false] { opacity:.5; text-decoration:line-through }
i { display:inline-block; width:.75em; height:.75em; margin-right:.4em; border-radius:2px }
aside { position:absolute; z-index:5; pointer-events:none; white-space:pre-line; max-width:90%;
  max-height:min(180px, 65%); overflow:auto; overscroll-behavior:contain;
  background:var(--bg); color:var(--text); padding:6px 10px; border:1px solid var(--grid);
  box-shadow:0 2px 10px #0002; border-radius:8px; font-size:12px }
`;

function append(parent, name, text) {
  const node = document.createElement(name);
  if (text != null) node.textContent = text;
  parent.append(node);
  return node;
}

function chartText(english, chinese) {
  return /^zh(-|$)/i.test(document.documentElement.lang) ? chinese : english;
}

function draw(panel, config, hidden) {
  const { spec, title, description, summary, height = 280 } = config;
  const rows = normalize(config);
  panel.replaceChildren();
  if (config.showHeader !== false) {
    append(panel, "strong", title);
    if (description) append(panel, "small", description);
  }
  if (!rows.length) {
    append(panel, "small", chartText("No data","暂无数据"));
    return;
  }
  const width = panel.clientWidth || 300;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", height ?? 280);
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", title);
  panel.append(svg);
  function el(tag, attrs = {}, text, parent = svg) {
    const node = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs)) if (value != null) node.setAttribute(key, value);
    if (text != null) node.textContent = text;
    parent.append(node);
    return node;
  }
  const nav = append(panel, "nav");
  function legend(key, paint) {
    key = String(key);
    const button = append(nav, "button", key);
    const swatch = document.createElement("i");
    swatch.style.background = paint;
    button.prepend(swatch);
    button.setAttribute("aria-pressed", String(!hidden.has(key)));
    button.onclick = () => {
      if (hidden.has(key)) hidden.delete(key);
      else hidden.add(key);
      const index = [...nav.children].indexOf(button);
      draw(panel, config, hidden);
      panel.querySelector("nav")?.children[index]?.focus({ preventScroll:true });
    };
  }
  const popup = append(panel, "aside");
  popup.hidden = true;
  popup.setAttribute("role", "tooltip");
  function tip(node, text) {
    node.setAttribute("data-tip", text);
    node.setAttribute("aria-label", text);
    node.setAttribute("tabindex", "0");
  }
  function show(event) {
    const node = event.target.closest("[data-tip]");
    popup.hidden = !node;
    if (!node) return;
    const text = node.getAttribute("data-tip");
    if (popup.textContent !== text) {
      popup.textContent = text;
      popup.scrollTop = 0;
    }
    const scrollable = popup.scrollHeight > popup.clientHeight;
    popup.style.pointerEvents = scrollable ? "auto" : "none";
    const box = panel.getBoundingClientRect();
    const mark = node.getBoundingClientRect();
    const x = (scrollable ? mark.left : event.clientX ?? mark.left + mark.width / 2) - box.left;
    const y = (scrollable ? mark.top : event.clientY ?? mark.top) - box.top;
    popup.style.left = Math.max(0, Math.min(x + 8, width - popup.offsetWidth)) + "px";
    const top = y > popup.offsetHeight + 10 ? y - popup.offsetHeight - 8 : y + 10;
    popup.style.top = Math.max(0, Math.min(top, panel.clientHeight - popup.offsetHeight)) + "px";
  }
  let pinned = false;
  svg.onpointermove = event => { if (!pinned) show(event); };
  svg.onpointerdown = event => {
    pinned = event.pointerType === "touch" && !!event.target.closest("[data-tip]");
    show(event);
  };
  svg.addEventListener("focusin", show);
  svg.onpointerleave = event => { if (!pinned && event.relatedTarget !== popup) popup.hidden = true; };
  popup.onpointerleave = () => { if (!pinned) popup.hidden = true; };
  svg.addEventListener("focusout", () => { pinned = false; popup.hidden = true; });
  svg.onkeydown = event => {
    if (event.key === "Escape") { pinned = false; popup.hidden = true; }
    if (popup.scrollHeight > popup.clientHeight && ["ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      popup.scrollTop += event.key === "ArrowDown" ? 40 : -40;
    }
  };
  const formatter = new Intl.NumberFormat(document.documentElement.lang || undefined, {
    minimumFractionDigits: 0,
    ...(spec.valueDecimals === undefined && !spec.valueFormat && spec.type !== "pie"
      ? { maximumSignificantDigits: 15 }
      : { maximumFractionDigits: spec.valueDecimals ?? (spec.valueFormat ? 15 : 1) }),
    ...(spec.currency ? {style:"currency", currency:spec.currency} : {}),
    ...spec.valueFormat
  });
  const precise = spec.valueFormat ? formatter : new Intl.NumberFormat(document.documentElement.lang || undefined, { maximumSignificantDigits: 17 });
  const render = cartesianTypes.has(spec.type) ? cartesian : special;
  render({ svg, el, width, height:height ?? 280, spec, rows, hidden, legend, tip,
    color: (key, i = 0) => Object.hasOwn(spec.colors ?? {}, key) ? spec.colors[key] : `var(--chart-${i % 8 + 1})`,
    exact: n => precise.format(n), format: n => formatter.format(n)
  });
  if (!nav.childElementCount) nav.remove();
  if (summary) append(panel, "small", summary);
}

class LocalChart extends HTMLElement {
  #config = null;
  #hidden = new Map();
  #observer = new ResizeObserver(() => {
    if (this.clientWidth !== this.#width) this.#render();
  });
  #width;
  #language;
  #syncLanguage = () => {
    if (this.#language !== document.documentElement.lang) this.#render();
  };
  constructor() {
    super();
    this.attachShadow({ mode:"open" });
    append(this.shadowRoot, "style", style);
    append(this.shadowRoot, "main");
  }
  connectedCallback() {
    this.#observer.observe(this);
    window.addEventListener("chathtml:set_globals", this.#syncLanguage);
    this.#render();
  }
  disconnectedCallback() {
    this.#observer.disconnect();
    window.removeEventListener("chathtml:set_globals", this.#syncLanguage);
  }
  get config() { return this.#config; }
  set config(value) {
    this.#config = value;
    this.#hidden.clear();
    queueMicrotask(() => { if (this.isConnected && this.#config === value) this.#render(); });
  }
  #render() {
    this.#language = document.documentElement.lang;
    this.#width = this.clientWidth;
    const root = this.shadowRoot.querySelector("main");
    root.replaceChildren();
    const config = this.#config;
    if (config === null) return;
    try {
      const charts = config.charts === undefined ? [config] : config.charts;
      if (config.charts !== undefined &&
          (Object.keys(config).length !== 1 || !Array.isArray(charts) || ![2,3].includes(charts.length) ||
           new Set(charts.map(c => c.id)).size !== charts.length)) throw Error("Invalid comparison");
      // Size the grid with every panel present before measuring any plot.
      const panels = charts.map(() => append(root, "section"));
      for (const [index, chart] of charts.entries()) {
        if (!this.#hidden.has(chart.id)) this.#hidden.set(chart.id, new Set());
        draw(panels[index], chart, this.#hidden.get(chart.id));
      }
    } catch (error) {
      root.replaceChildren();
      const message = chartText("Chart error: ", "图表错误 · ") + error.message;
      append(root, "small", message).setAttribute("role", "alert");
      window.dispatchEvent(new ErrorEvent("error", { message, error }));
    }
  }
}
customElements.define("chathtml-chart", LocalChart);
window.mountChart = (container, config) => {
  const chart = document.createElement("chathtml-chart");
  container.replaceChildren(chart);
  chart.config = config;
  return chart;
};
