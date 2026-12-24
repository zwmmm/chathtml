import * as P from "./primitives/alert-dialog";
import { View, StyleSheet } from "react-native";
import { useLook } from "./theme";
import { buttonTextVariants, buttonVariants } from "./button";
import { TextClassContext } from "./text";
export function AlertDialogAction(props: React.ComponentProps<typeof P.Action>) {
  const l = useLook();
  const variant = "default";
  return (
    <TextClassContext.Provider value={buttonTextVariants(l, variant)}>
      <P.Action style={buttonVariants(l, variant, "default")} {...props} />
    </TextClassContext.Provider>
  );
}
export function AlertDialogCancel(props: React.ComponentProps<typeof P.Cancel>) {
  const l = useLook();
  const variant = "outline";
  return (
    <TextClassContext.Provider value={buttonTextVariants(l, variant)}>
      <P.Cancel style={buttonVariants(l, variant, "default")} {...props} />
    </TextClassContext.Provider>
  );
}
export const AlertDialog = P.Root;
export const AlertDialogTrigger = P.Trigger;
export const AlertDialogPortal = P.Portal;
export function AlertDialogOverlay(props: React.ComponentProps<typeof P.Overlay>) {
  return (
    <P.Overlay
      style={{
        ...StyleSheet.absoluteFillObject,
        justifyContent: "center",
        alignItems: "center",
        padding: 16,
        backgroundColor: "rgba(0,0,0,0.45)",
      }}
      {...props}
    />
  );
}
export function AlertDialogContent({ style, ...props }: React.ComponentProps<typeof P.Content>) {
  const l = useLook();
  return (
    <P.Portal>
      <AlertDialogOverlay>
        <P.Content
          style={[
            { backgroundColor: l.c.surface0, padding: 18, borderRadius: 14, width: "100%", maxWidth: 480, gap: 16 },
            style,
          ]}
          {...props}
        />
      </AlertDialogOverlay>
    </P.Portal>
  );
}
export function AlertDialogHeader(props: React.ComponentProps<typeof View>) {
  return <View style={{ gap: 6 }} {...props} />;
}
export function AlertDialogFooter(props: React.ComponentProps<typeof View>) {
  return <View style={{ flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: 8 }} {...props} />;
}
export function AlertDialogTitle(props: React.ComponentProps<typeof P.Title>) {
  const l = useLook();
  return <P.Title style={[l.body, { fontWeight: "600" }]} {...props} />;
}
export function AlertDialogDescription(props: React.ComponentProps<typeof P.Description>) {
  const l = useLook();
  return <P.Description style={l.small} {...props} />;
}
