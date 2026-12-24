import { View } from "react-native";
import * as RadioGroupPrimitive from "./primitives/radio-group";
import { useLook } from "./theme";
function RadioGroup(props: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return <RadioGroupPrimitive.Root style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18 }} {...props} />;
}
function RadioGroupItem({
  children,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item> & { children?: React.ReactNode }) {
  const { c } = useLook();
  const { value } = RadioGroupPrimitive.useRadioGroupContext();
  return (
    <RadioGroupPrimitive.Item
      style={{
        flexDirection: "row",
        alignItems: "center",
        maxWidth: "100%",
        gap: 8,
        minHeight: 42,
        opacity: props.disabled ? 0.5 : 1,
      }}
      {...props}
    >
      <View
        style={{
          borderWidth: 1,
          borderRadius: 9,
          width: 18,
          height: 18,
          borderColor: props.value === value ? c.accent : c.foregroundMuted,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <RadioGroupPrimitive.Indicator
          style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent }}
        />
      </View>
      {children}
    </RadioGroupPrimitive.Item>
  );
}
export { RadioGroup, RadioGroupItem };
