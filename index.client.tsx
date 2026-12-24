import type { PluginClientContext, PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { Markdown } from "@getpaseo/plugin/client/ui";
import { z } from "zod";
import { NativeReply } from "./client/native/reply";
import { nativeReply } from "./client/native/model";
import { ChatCard } from "./client/card";
import { transformReply } from "./client/references";
import { reference } from "./shared/cards";

function ReplyMarkdown({ item }: PluginTimelineItemProps<{ text: string }>) {
  return <Markdown>{item.data.text}</Markdown>;
}

export default function contribute(client: PluginClientContext) {
  const cleanups = [
    client.addTimelineRenderer({
      kind: "card", version: 1, schema: z.union([reference, z.strictObject({ pending: z.literal(true) })]),
      Component: ChatCard,
    }),
    client.addTimelineRenderer({
      kind: "markdown", version: 1, schema: z.object({ text: z.string() }), Component: ReplyMarkdown,
    }),
    client.addTimelineRenderer({
      kind: "native", version: 1, schema: nativeReply, Component: NativeReply,
    }),
    client.addTimelineTransformer({
      id: "chathtml-reference",
      query: { itemType: "assistant_message" },
      transform: ({ item, phase }) => transformReply(item.text, phase, item.messageId),
    }),
  ];
  return () => { for (const cleanup of cleanups) void cleanup(); };
}
