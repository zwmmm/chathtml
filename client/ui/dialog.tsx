import * as P from "./primitives/dialog";
import { View, StyleSheet } from "react-native";
import { useLook } from "./theme";
export const DialogClose = P.Close;
export const Dialog = P.Root;
export const DialogTrigger = P.Trigger;
export const DialogPortal = P.Portal;
export function DialogOverlay(props: React.ComponentProps<typeof P.Overlay>) {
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
export function DialogContent({ style, ...props }: React.ComponentProps<typeof P.Content>) {
  const l = useLook();
  return (
    <P.Portal>
      <DialogOverlay>
        <P.Content
          style={[
            { backgroundColor: l.c.surface0, padding: 18, borderRadius: 14, width: "100%", maxWidth: 480, gap: 16 },
            style,
          ]}
          {...props}
        />
      </DialogOverlay>
    </P.Portal>
  );
}
export function DialogHeader(props: React.ComponentProps<typeof View>) {
  return <View style={{ gap: 6 }} {...props} />;
}
export function DialogFooter(props: React.ComponentProps<typeof View>) {
  return <View style={{ flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: 8 }} {...props} />;
}
export function DialogTitle(props: React.ComponentProps<typeof P.Title>) {
  const l = useLook();
  return <P.Title style={[l.body, { fontWeight: "600" }]} {...props} />;
}
export function DialogDescription(props: React.ComponentProps<typeof P.Description>) {
  const l = useLook();
  return <P.Description style={l.small} {...props} />;
}
