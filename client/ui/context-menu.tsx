import * as P from "./primitives/context-menu";
import { StyleSheet } from "react-native";
import { useLook } from "./theme";
import { Text } from "./text";
import { Icon } from "./icon";
export const ContextMenu = P.Root;
export const ContextMenuTrigger = P.Trigger;
export function ContextMenuContent({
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
export const ContextMenuGroup = P.Group;
export const ContextMenuSub = P.Sub;
export const ContextMenuRadioGroup = P.RadioGroup;
export const ContextMenuPortal = P.Portal;
const row = { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, minHeight: 42 } as const;
export function ContextMenuSubTrigger({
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
export function ContextMenuSubContent(props: React.ComponentProps<typeof P.SubContent>) {
  return <P.SubContent style={{ paddingLeft: 12 }} {...props} />;
}
export function ContextMenuItem(props: React.ComponentProps<typeof P.Item>) {
  return <P.Item style={row} {...props} />;
}
export function ContextMenuRadioItem({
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
export function ContextMenuCheckboxItem({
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
export function ContextMenuLabel(props: React.ComponentProps<typeof P.Label>) {
  const l = useLook();
  return <P.Label style={[l.small, { padding: 8 }]} {...props} />;
}
export function ContextMenuSeparator(props: React.ComponentProps<typeof P.Separator>) {
  const { c } = useLook();
  return <P.Separator style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} {...props} />;
}
export function ContextMenuShortcut(props: React.ComponentProps<typeof Text>) {
  return <Text variant="muted" style={{ marginLeft: "auto" }} {...props} />;
}
