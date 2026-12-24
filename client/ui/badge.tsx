import { View } from "react-native";
import { Slot } from "./primitives/slot";
import { TextClassContext } from "./text";
import { useLook, type Look } from "./theme";
type BadgeProps = React.ComponentProps<typeof View> & {
  asChild?: boolean;
  variant?: "default" | "outline" | "destructive" | "secondary";
};
function badgeVariants(l: Look, variant: BadgeProps["variant"]) {
  return {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 3,
    alignItems: "center",
    flexDirection: "row",
    gap: 4,
    maxWidth: "100%",
    borderColor: variant === "outline" ? l.c.border : "transparent",
    backgroundColor:
      variant === "default"
        ? l.c.accent
        : variant === "destructive"
        ? l.c.statusDanger
        : variant === "outline"
        ? "transparent"
        : l.c.surface1,
  } as const;
}
function badgeTextVariants(l: Look, variant: BadgeProps["variant"]) {
  return {
    fontSize: l.small.fontSize,
    fontWeight: "500",
    color: variant === "default" || variant === "destructive" ? l.c.accentForeground : l.c.foreground,
  } as const;
}
function Badge({ variant = "default", asChild, style, ...props }: BadgeProps) {
  const l = useLook();
  const Component = asChild ? Slot : View;
  return (
    <TextClassContext.Provider value={badgeTextVariants(l, variant)}>
      <Component style={[badgeVariants(l, variant), style]} {...props} />
    </TextClassContext.Provider>
  );
}
export { Badge, badgeTextVariants, badgeVariants, type BadgeProps };
