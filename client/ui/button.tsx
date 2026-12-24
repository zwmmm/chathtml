import { Pressable, type PressableProps } from "react-native";
import { Text, TextClassContext } from "./text";
import { useLook, type Look } from "./theme";

type ButtonProps = PressableProps & {
  label?: string;
  variant?: "default" | "primary" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  size?: "default" | "sm" | "lg" | "icon";
  selected?: boolean;
};
function buttonVariants(l: Look, variant: ButtonProps["variant"], size: ButtonProps["size"]) {
  const filled = variant === "primary" || variant === "default";
  const color = filled
    ? l.c.accent
    : variant === "destructive"
    ? l.c.statusDanger
    : variant === "secondary"
    ? l.c.surface1
    : variant === "outline"
    ? l.c.surface0
    : "transparent";
  return {
    ...l.field,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "100%",
    borderColor: variant === "outline" ? l.c.border : "transparent",
    backgroundColor: color,
    minHeight: size === "lg" ? 48 : size === "sm" ? 36 : 42,
    paddingHorizontal: size === "icon" ? 6 : size === "lg" ? 20 : size === "sm" ? 9 : 12,
    ...(size === "icon" ? { minWidth: 40 } : {}),
  } as const;
}
function buttonTextVariants(l: Look, variant: ButtonProps["variant"]) {
  return {
    fontWeight: "500",
    color:
      variant === "primary" || variant === "default" || variant === "destructive"
        ? l.c.accentForeground
        : variant === "ghost" || variant === "link"
        ? l.c.accent
        : l.c.foreground,
    textDecorationLine: variant === "link" ? "underline" : "none",
  } as const;
}
function Button({
  variant = "default",
  size = "default",
  label,
  children,
  selected,
  disabled,
  style,
  ...props
}: ButtonProps) {
  const l = useLook();
  return (
    <TextClassContext.Provider value={buttonTextVariants(l, variant)}>
      <Pressable
        role="button"
        accessibilityState={{ selected, disabled: !!disabled }}
        disabled={disabled}
        style={(state) => [
          buttonVariants(l, variant, size),
          { opacity: disabled ? 0.5 : state.pressed ? 0.75 : 1 },
          typeof style === "function" ? style(state) : style,
        ]}
        {...props}
      >
        {label != null ? <Text>{label}</Text> : children}
      </Pressable>
    </TextClassContext.Provider>
  );
}
export { Button, buttonVariants, buttonTextVariants };
export type { ButtonProps };
