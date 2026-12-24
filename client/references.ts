import type { PluginTimelineTransformResult } from "@getpaseo/plugin";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { reference } from "../shared/cards";

export function transformReply(text: string, phase: "streaming" | "complete", messageId?: string): PluginTimelineTransformResult | undefined {
  const marker = "::chathtml{";
  const streaming = phase === "streaming";
  if (!text.includes("openblocks") && !text.includes("chathtml") && !(streaming && /(?:^|\n) {0,3}::[a-z]{0,8}$/.test(text))) return;
  const blocks = fromMarkdown(text, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  }).children;
  const definitions = blocks.flatMap((block) => {
    if (block.type !== "definition" || !block.position) return [];
    return [{ start: block.position.start.offset ?? 0, text: text.slice(block.position.start.offset, block.position.end.offset) }];
  });
  const items: PluginTimelineTransformResult["items"] = [];
  let previous = 0;
  let native = false;
  function addMarkdown(end: number) {
    const chunk = text.slice(previous, end);
    if (!chunk.trim()) return;
    const missing = definitions.filter((definition) => definition.start < previous || definition.start >= end);
    items.push({
      type: "plugin", kind: "markdown", version: 1,
      data: { text: missing.length ? chunk + "\n\n" + missing.map((definition) => definition.text).join("\n") : chunk },
    });
  }

  for (const block of blocks) {
    if (!block.position) continue;
    if (block.type === "code" && (block.lang === "chathtml" || block.lang === "openblocks" || block.lang === "chathtml-ui") && !block.meta) {
      const { start, end } = block.position;
      if (start.offset === undefined || end.offset === undefined) continue;
      const raw = text.slice(start.offset, end.offset);
      const fence = /^(`{3,}|~{3,})/.exec(raw)?.[1];
      if (!fence) continue;
      const closed = raw.slice(raw.lastIndexOf("\n") + 1).trim().startsWith(fence);
      addMarkdown(start.offset);
      items.push({ type: "plugin", kind: block.lang === "chathtml-ui" ? "ui" : "jsx", version: 1, data: {
        source: block.value, pending: streaming && !closed && !text.slice(end.offset).trim(),
      } });
      previous = end.offset;
      native = true;
      continue;
    }
    if (block.type !== "paragraph") continue;
    const start = block.position.start.offset;
    const end = block.position.end.offset;
    if (start === undefined || end === undefined) continue;
    const lines = /(?:^|\r?\n)( {0,3}(::[^\r\n]*))/g;
    for (const match of text.slice(start, end).matchAll(lines)) {
      const offset = start + match.index + match[0].length - match[1].length;
      const lineStart = offset === 0 ? 0 : text.lastIndexOf("\n", offset - 1) + 1;
      if (!/^ {0,3}$/.test(text.slice(lineStart, offset))) continue;
      if (!/^[ \t]*(?:\r?\n|$)/.test(text.slice(offset + match[1].length))) continue;
      const startsInText = block.children.some((child) =>
        child.type === "text" &&
        (child.position?.start.offset ?? Infinity) <= offset &&
        (child.position?.end.offset ?? -1) > offset);
      if (!startsInText) continue;
      const line = match[2].trimEnd();
      const atStreamEnd = streaming && offset + match[1].length === text.length;
      if (line.startsWith(marker) && line.endsWith("}")) {
        try {
          const card = reference.safeParse(JSON.parse(line.slice(marker.length - 1)));
          if (!card.success) continue;
          addMarkdown(lineStart);
          items.push({ type: "plugin", kind: "card", version: 1, data: card.data });
          previous = offset + match[1].length;
          continue;
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
        }
      }
      if (atStreamEnd && (marker.startsWith(line) || line.startsWith(marker))) {
        addMarkdown(lineStart);
        items.push({ type: "plugin", kind: "card", version: 1, data: { pending: true } });
        previous = text.length;
      }
    }
  }

  if (items.length === 0) return;
  addMarkdown(text.length);
  if (native) return { items: [{ type: "plugin", kind: "native", version: 1, id: "native",
    data: { streaming, ...(messageId && { messageId }), parts: items.map(({ kind, data }) => ({ kind, data })) },
  }] };
  return { items };
}
