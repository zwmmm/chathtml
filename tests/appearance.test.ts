import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { buildDocument, frameTheme } from "../client/document";

const theme = {
  colors: {
    surface0: "#181028", surface1: "#291e38", surface2: "#372b48", border: "#594968",
    foreground: "#f8efff", foregroundMuted: "#c2b1d2", accent: "#dbb5ff", accentForeground: "#220a38",
    statusSuccess: "#73dca2", statusWarning: "#ffd080", statusDanger: "#ff8492",
  },
  fontSize: { sm: 14, base: 17, lg: 19, xl: 22, "2xl": 24, "3xl": 27, "4xl": 32, content: 19, code: 13 },
};

test("a running frame receives its initial appearance and applies font-only and theme changes in place", async () => {
  const properties = new Map<string, string>();
  const parent = { postMessage() {} };
  const window = Object.assign(new EventTarget(), {
    parent,
    ChatHTML: undefined as unknown as { widgetState: { modelContent: { seats: number } } },
  });
  const root = {
    lang: "", dataset: { theme: "" },
    style: {
      colorScheme: "",
      setProperty(key: string, value: string) { properties.set(key, value); },
    },
  };
  const document = Object.assign(new EventTarget(), { documentElement: root });
  const appearance = frameTheme(theme, '"Georgia", serif');
  const html = buildDocument("<button>Confirm</button>", { modelContent: { seats: 25 }, privateContent: null },
    true, true, appearance);
  runInNewContext(html.split("<script>")[1].split("</script>")[0], {
    window, document, CustomEvent, setTimeout, clearTimeout,
  });
  const update = (next: typeof appearance) => {
    const event = new Event("message");
    Object.assign(event, { source: parent, data: { channel: "chathtml-host", type: "theme", appearance: next } });
    window.dispatchEvent(event);
  };

  assert.equal(root.lang, "en");
  update(frameTheme(theme, '"Georgia", serif', "zh-CN"));
  assert.equal(root.lang, "zh-CN");
  assert.equal(root.dataset.theme, "dark");
  assert.equal(properties.get("--background"), "#181028");
  assert.equal(properties.get("--secondary"), "#291e38");
  assert.equal(properties.get("--muted"), "#372b48");
  assert.equal(properties.get("--primary"), "#dbb5ff");
  assert.equal(properties.get("--primary-foreground"), "#220a38");
  assert.equal(properties.get("--success"), "#73dca2");
  assert.equal(properties.get("--warning"), "#ffd080");
  assert.equal(properties.get("--destructive"), "#ff8492");
  assert.equal(properties.get("--chathtml-font-ui"), '"Georgia", serif');
  assert.equal(properties.get("--chathtml-size-ui"), "17px");
  assert.equal(properties.get("--chathtml-size-content"), "19px");
  assert.equal(properties.get("--chathtml-size-code"), "13px");

  const api = window.ChatHTML;
  const state = api.widgetState;
  update(frameTheme(theme, "'Noto Sans CJK SC', sans-serif"));
  assert.equal(properties.get("--chathtml-font-ui"), "'Noto Sans CJK SC', sans-serif");
  assert.equal(window.ChatHTML, api);
  assert.equal(api.widgetState, state);
  assert.equal(api.widgetState.modelContent.seats, 25);

  update(frameTheme({ colors: { ...theme.colors, surface0: "#f5ece3", accent: "#634534" } }));
  assert.equal(root.style.colorScheme, "light");
  assert.equal(properties.get("--background"), "#f5ece3");
  assert.equal(properties.get("--primary"), "#634534");
  assert.equal(properties.get("--chathtml-font-ui"), "");
  assert.equal(properties.get("--chathtml-size-content"), "14px");
});

test("font values outside a local font stack fall back without entering the frame", () => {
  for (const font of ['url("https://example.org/font")', 'var(--unavailable)', 'Arial; color:red', '</script>', 'inherit', 'Arial /* test */']) {
    assert.equal(frameTheme(theme, font).visualizationStyleVariables["--chathtml-font-ui"], "", font);
  }
});
