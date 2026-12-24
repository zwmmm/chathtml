import * as SwitchPrimitives from "./primitives/switch";
import { View } from "react-native";
import { useLook } from "./theme";
function Switch({
  children,
  ...props
}: React.ComponentProps<typeof SwitchPrimitives.Root> & { children?: React.ReactNode }) {
  const { c } = useLook();
  return (
    <SwitchPrimitives.Root
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: 42,
        opacity: props.disabled ? 0.5 : 1,
      }}
      {...props}
    >
      <View
        style={{ width: 38, borderRadius: 12, padding: 2, backgroundColor: props.checked ? c.accent : c.surface2 }}
      >
        <SwitchPrimitives.Thumb
          style={{
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: props.checked ? c.accentForeground : c.surface0,
            transform: [{ translateX: props.checked ? 16 : 0 }],
          }}
        />
      </View>
      {children}
    </SwitchPrimitives.Root>
  );
}
export { Switch };
