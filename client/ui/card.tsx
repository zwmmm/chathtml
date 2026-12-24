import { View } from "react-native";
import { Text } from "./text";
import { useLook } from "./theme";
type Section = React.ComponentProps<typeof View>;
function Card({ style, ...props }: Section) {
  const l = useLook();
  return (
    <View
      style={[
        {
          backgroundColor: l.c.surface0,
          borderColor: l.c.border,
          borderWidth: 1,
          borderRadius: 14,
          padding: 16,
          gap: 12,
        },
        style,
      ]}
      {...props}
    />
  );
}
function CardHeader(props: Section) {
  return <View style={{ gap: 6 }} {...props} />;
}
function CardTitle(props: React.ComponentProps<typeof Text>) {
  return <Text variant="h3" {...props} />;
}
function CardDescription(props: React.ComponentProps<typeof Text>) {
  return <Text variant="muted" {...props} />;
}
const CardContent = View;
function CardFooter(props: Section) {
  return <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8 }} {...props} />;
}
export { Card, CardHeader, CardContent, CardTitle, CardDescription, CardFooter };
