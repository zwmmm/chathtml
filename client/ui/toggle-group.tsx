import * as ToggleGroupPrimitive from "./primitives/toggle-group";
import { Icon as ToggleGroupIcon } from "./icon";
import { toggleVariants } from "./toggle";
import { useLook } from "./theme";
function ToggleGroup(props: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return <ToggleGroupPrimitive.Root style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }} {...props} />;
}
function ToggleGroupItem(props: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  const { value } = ToggleGroupPrimitive.useRootContext();
  const selected = ToggleGroupPrimitive.utils.getIsSelected(value, props.value);
  const l = useLook();
  return <ToggleGroupPrimitive.Item style={toggleVariants(l, selected)} {...props} />;
}
export { ToggleGroup, ToggleGroupIcon, ToggleGroupItem };
