import { realpath } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { readLocalResource } from "./skill";

const dependencies = {
  lucide: ["1.17.0", "dist/umd/lucide.js"],
  "@floating-ui/core": ["1.7.3", "dist/floating-ui.core.umd.min.js"],
  "@floating-ui/dom": ["1.7.4", "dist/floating-ui.dom.umd.min.js"],
} as const;

async function dependency(packageDirectory: string, name: keyof typeof dependencies) {
  const [version, path] = dependencies[name];
  const root = join(await realpath(packageDirectory), "node_modules", name);
  const manifest = JSON.parse(await readLocalResource(join(root, "package.json"), 64 * 1024));
  if (manifest.name !== name || manifest.version !== version) {
    throw new Error("Required local Visualize dependency has the wrong version: " + name);
  }
  return (await readLocalResource(join(root, path), 1024 * 1024)).replace(/^\/\/# sourceMappingURL=.*$/gm, "");
}

function script(source: string, id?: string) {
  return `<script${id ? ` id="${id}"` : ""}>${source.replace(/<\/script/gi, "<\\/script")}</script>`;
}

const staticBindings = z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/),
  z.strictObject({ type: z.literal("json"), value: z.json() }));
const bindingPrefix = "<!-- vis-bindings\n";
const bindingSuffix = "\n-->\n";
const bindingLimit = 32 * 1024;

function bindings(fragment: string) {
  if (!fragment.startsWith("<!-- vis-bindings")) return;
  const end = fragment.indexOf(bindingSuffix, bindingPrefix.length);
  const declaration = fragment.slice(bindingPrefix.length, end);
  if (!fragment.startsWith(bindingPrefix) || end < 0 || /[<>]/.test(declaration) ||
      Buffer.byteLength(fragment.slice(0, end + bindingSuffix.length), "utf8") > bindingLimit) {
    throw new Error("Invalid Visualize data declaration.");
  }
  const result = staticBindings.safeParse(JSON.parse(declaration));
  const names = result.success ? Object.keys(result.data) : [];
  if (!result.success || names.length > 8 || names.some((name) => name === "constructor" || name === "prototype")) {
    throw new Error("Invalid Visualize data declaration. Use up to eight named embedded JSON sources.");
  }
  return result.data;
}

export async function addVisualizeRuntime(fragment: string, resource: ((path: string) => Promise<string>) | undefined,
  packageDirectory: string) {
  const init = await readLocalResource(join(await realpath(packageDirectory), "server", "init.css"), 32 * 1024);
  if (!resource) return { html: `<style>${init}</style>${fragment}`, bindings: undefined };
  const [css, template] = await Promise.all([resource("assets/visualize.css"), resource("assets/visualize.html")]);
  const scripts = [...template.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const [tooltip, tabs, carousel, lucide, icons] = scripts;
  if (scripts.length !== 5 || !tabs[1].includes('id="codex-visualization-tabs"') ||
      !carousel[1].includes('id="codex-visualization-carousel"') ||
      !lucide[1].includes("https://unpkg.com/lucide@1.17.0/dist/umd/lucide.js")) {
    throw new Error("Unsupported Visualize 1.0.97 template.");
  }

  const frontend: string[] = [];
  const tail: string[] = [];
  if (/\bmountChart\s*\(|\bdata-viz-chart\b/.test(fragment)) {
    const root = join(await realpath(packageDirectory), "server", "charts");
    const sources = await Promise.all(["cartesian.js", "special.js", "element.js"].map(
      file => readLocalResource(join(root, file), 256 * 1024)));
    frontend.push(script(`(() => { "use strict";\n${sources.join("\n")}\n})();`, "chathtml-charts"));
  }
  if (/\bdata-tooltip(?:[\s="'])/.test(fragment)) {
    const [core, dom] = await Promise.all([
      dependency(packageDirectory, "@floating-ui/core"),
      dependency(packageDirectory, "@floating-ui/dom"),
    ]);
    const start = tooltip[2].indexOf("  const loadScript =");
    const end = tooltip[2].indexOf("  const tooltipPlacements", start);
    if (start < 0 || end <= start) throw new Error("Unsupported Visualize tooltip loader.");
    const localTooltip = tooltip[2].slice(0, start) +
      "  const getPositioning = () => positioningReady;\n" + tooltip[2].slice(end);
    frontend.push(script(core), script(dom));
    tail.push(script(localTooltip));
  }
  if (/\brole\s*=\s*["']?tablist\b/i.test(fragment)) {
    tail.push(script(tabs[2], "codex-visualization-tabs"));
  }
  const hasCarousel = /\bviz-carousel\b/.test(fragment);
  if (hasCarousel) tail.push(script(carousel[2], "codex-visualization-carousel"));
  if (hasCarousel || /\bdata-lucide\b/.test(fragment)) {
    frontend.push(script(await dependency(packageDirectory, "lucide")));
    tail.push(script(icons[2]));
  }
  if (/<viz-calendar(?:[\s/>])/i.test(fragment)) frontend.push(script(await resource("assets/calendar.js")));
  if (/<dash-sources(?:[\s/>])/i.test(fragment)) frontend.push(script(await resource("assets/dashboard-sources.js")));

  return {
    html: `<style>${css}</style><style>${init}</style>${frontend.join("")}${fragment}${tail.join("")}`,
    bindings: bindings(fragment),
  };
}
