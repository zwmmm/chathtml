import * as P from "./primitives/dropdown-menu";
import { StyleSheet } from "react-native";
import { useLook } from "./theme";
import { Text } from "./text";
import { Icon } from "./icon";
export const DropdownMenu = P.Root;
export const DropdownMenuTrigger = P.Trigger;
export function DropdownMenuContent({
  style,
  ...props
}: React.ComponentProps<typeof P.Content> & { style?: import("react-native").ViewStyle }) {
  const l = useLook();
  return (
    <P.Portal>
      <P.Overlay style={StyleSheet.absoluteFill}>
        <P.Content
          sideOffset={6}
          style={{
            backgroundColor: l.c.surface0,
            borderRadius: 10,
            borderColor: l.c.border,
            borderWidth: 1,
            padding: 4,
            maxWidth: "92%",
            minWidth: 144,
            ...StyleSheet.flatten(style),
          }}
          {...props}
        />
      </P.Overlay>
    </P.Portal>
  );
}
export const DropdownMenuGroup = P.Group;
export const DropdownMenuSub = P.Sub;
export const DropdownMenuRadioGroup = P.RadioGroup;
export const DropdownMenuPortal = P.Portal;
const row = { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, minHeight: 42 } as const;
export function DropdownMenuSubTrigger({
  children,
  ...props
}: React.ComponentProps<typeof P.SubTrigger> & { children?: React.ReactNode }) {
  const { open } = P.useSubContext();
  return (
    <P.SubTrigger style={row} {...props}>
      {children}
      <Icon name={open ? "ChevronUp" : "ChevronDown"} />
    </P.SubTrigger>
  );
}
export function DropdownMenuSubContent(props: React.ComponentProps<typeof P.SubContent>) {
  return <P.SubContent style={{ paddingLeft: 12 }} {...props} />;
}
export function DropdownMenuItem(props: React.ComponentProps<typeof P.Item>) {
  return <P.Item style={row} {...props} />;
}
export function DropdownMenuRadioItem({
  children,
  ...props
}: React.ComponentProps<typeof P.RadioItem> & { children?: React.ReactNode }) {
  return (
    <P.RadioItem style={row} {...props}>
      {children}
      <P.ItemIndicator>
        <Icon name="Check" />
      </P.ItemIndicator>
    </P.RadioItem>
  );
}
export function DropdownMenuCheckboxItem({
  children,
  ...props
}: React.ComponentProps<typeof P.CheckboxItem> & { children?: React.ReactNode }) {
  return (
    <P.CheckboxItem style={row} {...props}>
      {children}
      <P.ItemIndicator>
        <Icon name="Check" />
      </P.ItemIndicator>
    </P.CheckboxItem>
  );
}
export function DropdownMenuLabel(props: React.ComponentProps<typeof P.Label>) {
  const l = useLook();
  return <P.Label style={[l.small, { padding: 8 }]} {...props} />;
}
export function DropdownMenuSeparator(props: React.ComponentProps<typeof P.Separator>) {
  const { c } = useLook();
  return <P.Separator style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} {...props} />;
}
export function DropdownMenuShortcut(props: React.ComponentProps<typeof Text>) {
  return <Text variant="muted" style={{ marginLeft: "auto" }} {...props} />;
}
