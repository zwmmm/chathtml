import * as SelectPrimitive from "./primitives/select";
import { StyleSheet } from "react-native";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { Icon } from "./icon";
import { useLook } from "./theme";

type Option = SelectPrimitive.Option;
const Select = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;
const SelectScrollUpButton = SelectPrimitive.ScrollUpButton;
const SelectScrollDownButton = SelectPrimitive.ScrollDownButton;
function SelectValue({ style, ...props }: React.ComponentProps<typeof SelectPrimitive.Value>) {
  const { value } = SelectPrimitive.useRootContext();
  const l = useLook();
  return (
    <SelectPrimitive.Value
      style={[l.ui, { flexShrink: 1 }, !value && { color: l.c.foregroundMuted }, style]}
      {...props}
    />
  );
}
function SelectTrigger({
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & { children?: React.ReactNode }) {
  const l = useLook();
  return (
    <SelectPrimitive.Trigger
      style={[l.field, { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }]}
      {...props}
    >
      {children}
      <Icon name="ChevronDown" color={l.c.foregroundMuted} />
    </SelectPrimitive.Trigger>
  );
}
function SelectContent({
  children,
  position = "popper",
  style,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content> & { style?: import("react-native").ViewStyle }) {
  const l = useLook();
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Overlay style={StyleSheet.absoluteFill}>
        <SelectPrimitive.Content
          position={position}
          sideOffset={5}
          style={{
            backgroundColor: l.c.surface0,
            borderWidth: 1,
            borderColor: l.c.border,
            borderRadius: 10,
            padding: 4,
            minWidth: 144,
            maxWidth: "94%",
            ...StyleSheet.flatten(style),
          }}
          {...props}
        >
          <ScrollView style={{ maxHeight: 240 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </SelectPrimitive.Content>
      </SelectPrimitive.Overlay>
    </SelectPrimitive.Portal>
  );
}
function SelectItem({
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item> & { children?: React.ReactNode }) {
  const l = useLook();
  const { value } = SelectPrimitive.useRootContext();
  return (
    <SelectPrimitive.Item
      style={{
        minHeight: 42,
        paddingHorizontal: 10,
        paddingVertical: 6,
        backgroundColor: value?.value === props.value ? l.c.surface1 : "transparent",
        borderRadius: 6,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
      }}
      {...props}
    >
      {children ?? <SelectPrimitive.ItemText style={[l.ui, { flexShrink: 1 }]} />}
      <SelectPrimitive.ItemIndicator>
        <Icon name="Check" color={l.c.accent} />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}
function SelectLabel(props: React.ComponentProps<typeof SelectPrimitive.Label>) {
  const l = useLook();
  return <SelectPrimitive.Label style={[l.small, { padding: 8 }]} {...props} />;
}
const SelectSeparator = SelectPrimitive.Separator;
export {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectLabel,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
  type Option,
};
