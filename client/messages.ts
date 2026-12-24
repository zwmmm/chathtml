import { defineTranslations, useTranslation } from "@getpaseo/plugin/client";
import { en, zh } from "./copy";

const messages = defineTranslations({ resources: { en, "zh-CN": zh, zh } });

export function useMessages() {
  return useTranslation(messages);
}
