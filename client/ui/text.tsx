import * as React from "react";
import { Text as RNText, type TextStyle, type StyleProp } from "react-native";
import { Slot } from "./primitives/slot";
import { useLook } from "./theme";

type TextVariant =
  | "default"
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "p"
  | "blockquote"
  | "code"
  | "lead"
  | "large"
  | "small"
  | "muted";
const TextClassContext = React.createContext<StyleProp<TextStyle>>(undefined);

function Text({
  style,
  asChild = false,
  variant = "default",
  ...props
}: React.ComponentProps<typeof RNText> & { variant?: TextVariant; asChild?: boolean }) {
  const l = useLook();
  const textStyle = React.useContext(TextClassContext);
  const Component = asChild ? Slot : RNText;
  const level = variant.startsWith("h") ? variant.slice(1) : undefined;
  const variants: Record<TextVariant, TextStyle> = {
    default: l.ui,
    p: l.body,
    h1: l.metric,
    h2: { fontSize: l.body.fontSize + 5 },
    h3: { fontSize: l.body.fontSize + 2 },
    h4: l.body,
    blockquote: { borderLeftWidth: 2, borderColor: l.c.border, paddingLeft: 12, fontStyle: "italic" },
    code: l.code,
    lead: { ...l.body, color: l.c.foregroundMuted },
    large: { ...l.body, fontWeight: "600" },
    small: { fontSize: l.small.fontSize },
    muted: l.small,
  };
  return (
    <Component
      role={level ? "heading" : undefined}
      aria-level={level}
      style={[l.ui, { flexShrink: 1 }, variants[variant], level ? { fontWeight: "600" } : null, textStyle, style]}
      {...props}
    />
  );
}
export { Text, TextClassContext };
