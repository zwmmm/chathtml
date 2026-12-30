import { en, zh } from "./copy";
import type { PluginTheme } from "@getpaseo/plugin";
import type { DataBindings, State } from "../shared/cards";

function localFontStack(value: string) {
  const stack = value.trim();
  if (!stack || /[<>{}();/\\!\r\n]/.test(stack) || /^(inherit|initial|unset|revert|revert-layer)$/i.test(stack)) return "";
  return stack;
}

export function frameTheme({ colors, fontSize }: PluginTheme, uiFont = "", locale = "en") {
  const { saveTimeout, readOnly, needsObject, tooLarge } = /^zh(-|$)/i.test(locale) ? zh : en;
  function channel(hex: string) {
    const value = parseInt(hex, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }

  const surface = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(colors.surface0);
  const dark = surface
    ? channel(surface[1]) * 0.2126 + channel(surface[2]) * 0.7152 + channel(surface[3]) * 0.0722 < 0.18
    : false;
  return {
    locale, messages: { saveTimeout, readOnly, needsObject, tooLarge },
    theme: dark ? "dark" : "light",
    visualizationTheme: dark ? "dark" : "light",
    visualizationStyleVariables: {
      "--chathtml-font-ui": localFontStack(uiFont),
      "--chathtml-size-ui": (fontSize?.base ?? 14) + "px",
      "--chathtml-size-content": (fontSize?.content ?? fontSize?.base ?? 14) + "px",
      "--chathtml-size-code": (fontSize?.code ?? 12) + "px",
      "--secondary": colors.surface1,
      "--secondary-foreground": colors.foreground,
      "--popover": colors.surface1,
      "--popover-foreground": colors.foreground,
      "--input": colors.border,
      "--success": colors.statusSuccess,
      "--warning": colors.statusWarning,
      "--background": colors.surface0,
      "--foreground": colors.foreground,
      "--card": colors.surface1,
      "--card-foreground": colors.foreground,
      "--muted": colors.surface2,
      "--muted-foreground": colors.foregroundMuted,
      "--accent": colors.accent,
      "--accent-foreground": colors.accentForeground,
      "--border": colors.border,
      "--destructive": colors.statusDanger,
      "--primary": colors.accent,
      "--primary-foreground": colors.accentForeground,
      "--ring": colors.accent,
    },
  };
}

function scriptJson(value: unknown) {
  return JSON.stringify(value).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
}

const bridge = String.raw`
const pending = new Map();
let sequence = 0;
let widgetState = initial.state;
let appearance = initial.appearance;
const statePersistence = initial.current ? "local" : "none";
const stateModelContext = initial.stateModelContext ? "untrusted" : "none";
let gesture = false;
let clicked = false;

function report(text) {
  document.getElementById("chathtml-status").textContent = text;
}

const visualization = initial.bindings && Object.freeze({
  get bindings() { return JSON.parse(JSON.stringify(initial.bindings)); },
  onData(name, callback) {
    if (typeof callback !== "function") throw new TypeError("onData requires a callback");
    let active = true;
    queueMicrotask(() => {
      if (active && Object.hasOwn(initial.bindings, name)) {
        callback(JSON.parse(JSON.stringify(initial.bindings[name].value)));
      }
    });
    return () => { active = false; };
  }
});
// Let the chat receive upward intent before the browser scrolls its viewport.
window.addEventListener("wheel", (event) => {
  if (!event.isTrusted || event.defaultPrevented || event.ctrlKey || event.deltaY >= 0 || window.scrollY > 0) return;
  for (const node of event.composedPath()) {
    if (!(node instanceof Element) || node.scrollHeight <= node.clientHeight) continue;
    const style = getComputedStyle(node);
    if (["auto", "scroll"].includes(style.overflowY) &&
        (node.scrollTop > 0 || style.overscrollBehaviorY !== "auto")) return;
  }
  window.parent.postMessage({ channel: "chathtml", type: "scroll-up" }, "*");
}, { passive: false });

window.addEventListener("pagehide", () => {
  for (const operation of pending.values()) clearTimeout(operation.timeout);
  pending.clear();
}, { once: true });

function syncGlobals() {
  document.documentElement.lang = appearance.locale;
  document.documentElement.dataset.theme = appearance.theme;
  document.documentElement.style.colorScheme = appearance.theme;
  for (const [key, value] of Object.entries(appearance.visualizationStyleVariables)) {
    document.documentElement.style.setProperty(key, value);
  }
  window.dispatchEvent(new CustomEvent("chathtml:set_globals", {
    detail: { globals: { ...appearance, widgetState, statePersistence, stateModelContext, visualization } }
  }));
}

function request(type, payload) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timeout = type === "save" ? setTimeout(() => {
      pending.delete(id);
      reject(new Error(appearance.messages.saveTimeout));
    }, 30000) : undefined;
    pending.set(id, { resolve, reject, timeout });
    window.parent.postMessage({ channel: "chathtml", type, id, payload }, "*");
  });
}

window.addEventListener("message", ({ data, source }) => {
  if (source !== window.parent && source !== null) return;
  if (!data || data.channel !== "chathtml-host") return;
  if (data.type === "theme") {
    appearance = data.appearance;
    syncGlobals();
    return;
  }
  const operation = pending.get(data.id);
  if (!operation) return;
  clearTimeout(operation.timeout);
  pending.delete(data.id);
  if (data.error) operation.reject(new Error(data.error));
  else operation.resolve(data.result);
});

for (const name of ["click", "auxclick", "submit"]) {
  window.addEventListener(name, (event) => {
    if (name === "auxclick" && event.button !== 1) return;
    if (event.isTrusted) {
      gesture = name !== "auxclick";
      clicked = name !== "submit";
      setTimeout(() => { gesture = clicked = false; }, 0);
    }
    if (name === "submit") return event.preventDefault();
    const link = event.target?.closest?.("a,area");
    const href = link?.getAttribute("href") ?? link?.getAttribute("xlink:href");
    if (href == null) return;
    event.preventDefault();
    if (event.isTrusted) api.openExternal({ href }).catch((error) => report(error.message));
  }, true);
}

let sending = false;
const api = {
  get widgetState() { return widgetState; },
  get locale() { return appearance.locale; },
  get theme() { return appearance.theme; },
  get visualizationTheme() { return appearance.visualizationTheme; },
  get visualizationStyleVariables() { return appearance.visualizationStyleVariables; },
  statePersistence,
  stateModelContext,
  ...visualization && { visualization },
  async setWidgetState(next) {
    try {
      if (!initial.current) throw new Error(appearance.messages.readOnly);
      const value = typeof next === "function" ? next(widgetState) : next;
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(appearance.messages.needsObject);
      const snapshot = JSON.stringify({
        modelContent: value.modelContent ?? null,
        privateContent: value.privateContent ?? null
      });
      if (new TextEncoder().encode(snapshot).length > 16384) throw new Error(appearance.messages.tooLarge);
      widgetState = JSON.parse(snapshot);
      await request("save", widgetState);
      report("");
    } catch (error) {
      report(error.message);
      throw error;
    }
  },
  async sendFollowUpMessage(message) {
    if (!initial.current || !gesture || sending) return false;
    sending = true;
    try {
      return await request("send", message);
    } catch (error) {
      report(error.message);
      throw error;
    } finally {
      sending = false;
    }
  },
  openExternal(link) {
    const href = link?.href;
    if (!clicked || typeof href !== "string" || !/^https?:\/\//i.test(href)) return Promise.resolve(false);
    clicked = false;
    return request("external", { href });
  }
};
Object.defineProperty(window, "ChatHTML", { value: Object.freeze(api) });
syncGlobals();
document.addEventListener("DOMContentLoaded", syncGlobals, { once: true });
window.parent.postMessage({ channel: "chathtml", type: "ready" }, "*");
`;

export function buildDocument(
  html: string,
  state: State | null,
  current: boolean,
  stateModelContext: boolean,
  appearance: ReturnType<typeof frameTheme>,
  bindings?: DataBindings,
) {
  return `<style>
#chathtml-status:empty {display:none}
</style><div id="chathtml-status" role="status"></div><script>(() => {
const initial = ${scriptJson({ state, current, stateModelContext, appearance, bindings })};
${bridge}
})();</script>${html}`;
}
