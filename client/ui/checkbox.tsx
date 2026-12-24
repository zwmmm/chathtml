import { View } from "react-native";
import * as CheckboxPrimitive from "./primitives/checkbox";
import { Icon } from "./icon";
import { useLook } from "./theme";
function Checkbox({
  children,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root> & { children?: React.ReactNode }) {
  const { c } = useLook();
  return (
    <CheckboxPrimitive.Root
      style={{
        flexDirection: "row",
        gap: 10,
        alignItems: "center",
        minHeight: 42,
        opacity: props.disabled ? 0.5 : 1,
      }}
      {...props}
    >
      <View
        style={{
          width: 18,
          height: 18,
          borderWidth: 1,
          borderColor: props.checked ? c.accent : c.foregroundMuted,
          borderRadius: 4,
          overflow: "hidden",
        }}
      >
        <CheckboxPrimitive.Indicator
          style={{ backgroundColor: c.accent, flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="Check" size={14} color={c.accentForeground} />
        </CheckboxPrimitive.Indicator>
      </View>
      {children}
    </CheckboxPrimitive.Root>
  );
}
export { Checkbox };
