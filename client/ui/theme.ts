import { createContext, useContext } from "react";
import type { PluginTheme } from "@getpaseo/plugin";
import type { useMessages } from "../messages";

export function appearance(theme: PluginTheme, font: string, t: ReturnType<typeof useMessages>["t"]) {
  const { colors: c, fontSize: size } = theme;
  const base = size?.base ?? 14;
  const ui = { color: c.foreground, fontSize: base, ...(font && { fontFamily: font }) };
  return {
    c,
    t,
    ui,
    body: { ...ui, fontSize: size?.content ?? base },
    small: { ...ui, color: c.foregroundMuted, fontSize: size?.sm ?? 12 },
    code: { color: c.foreground, fontSize: size?.code ?? 12, fontFamily: "monospace" },
    metric: { ...ui, fontSize: size?.["2xl"] ?? 24, fontWeight: "600" as const },
    field: {
      borderRadius: 9,
      borderWidth: 1,
      borderColor: c.border,
      paddingHorizontal: 10,
      paddingVertical: 8,
      minHeight: 42,
    },
    palette: [c.accent, c.statusSuccess, c.statusWarning, c.statusDanger, c.foregroundMuted],
  };
}
export type Look = ReturnType<typeof appearance>;

export const UITheme = createContext<Look | null>(null);
export function useLook() {
  const look = useContext(UITheme);
  if (!look) throw new Error("Wrap the card in UITheme.Provider");
  return look;
}
