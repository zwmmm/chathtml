import * as P from "./primitives/menubar";
import { StyleSheet } from "react-native";
import { useLook } from "./theme";
import { Text } from "./text";
import { Icon } from "./icon";
import { useState } from "react";
export const MenubarMenu = P.Menu;
export function Menubar({ value, onValueChange, ...props }: Partial<React.ComponentProps<typeof P.Root>>) {
  const [active, setActive] = useState<string>();
  return (
    <P.Root
      style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}
      value={onValueChange ? value : active}
      onValueChange={onValueChange ?? setActive}
      {...props}
    />
  );
}
export const MenubarTrigger = P.Trigger;
export function MenubarContent({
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
export const MenubarGroup = P.Group;
export const MenubarSub = P.Sub;
export const MenubarRadioGroup = P.RadioGroup;
export const MenubarPortal = P.Portal;
const row = { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, minHeight: 42 } as const;
export function MenubarSubTrigger({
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
export function MenubarSubContent(props: React.ComponentProps<typeof P.SubContent>) {
  return <P.SubContent style={{ paddingLeft: 12 }} {...props} />;
}
export function MenubarItem(props: React.ComponentProps<typeof P.Item>) {
  return <P.Item style={row} {...props} />;
}
export function MenubarRadioItem({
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
export function MenubarCheckboxItem({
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
export function MenubarLabel(props: React.ComponentProps<typeof P.Label>) {
  const l = useLook();
  return <P.Label style={[l.small, { padding: 8 }]} {...props} />;
}
export function MenubarSeparator(props: React.ComponentProps<typeof P.Separator>) {
  const { c } = useLook();
  return <P.Separator style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} {...props} />;
}
export function MenubarShortcut(props: React.ComponentProps<typeof Text>) {
  return <Text variant="muted" style={{ marginLeft: "auto" }} {...props} />;
}
