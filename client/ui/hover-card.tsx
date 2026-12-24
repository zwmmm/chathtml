import * as P from "./primitives/hover-card";
import { StyleSheet } from "react-native";
import { useLook } from "./theme";

export const HoverCard = P.Root;
export const HoverCardTrigger = P.Trigger;
export function HoverCardContent({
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
            padding: 12,
            maxWidth: "92%",
            ...StyleSheet.flatten(style),
          }}
          {...props}
        />
      </P.Overlay>
    </P.Portal>
  );
}
