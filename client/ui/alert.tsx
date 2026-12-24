import { View } from "react-native";
import { Text, TextClassContext } from "./text";
import { useLook } from "./theme";
function Alert({
  variant = "default",
  style,
  ...props
}: React.ComponentProps<typeof View> & { variant?: "default" | "destructive" }) {
  const { c } = useLook();
  return (
    <TextClassContext.Provider value={variant === "destructive" ? { color: c.statusDanger } : undefined}>
      <View
        role="alert"
        style={[
          {
            backgroundColor: c.surface1,
            borderColor: c.border,
            borderWidth: 1,
            borderRadius: 10,
            padding: 12,
            gap: 4,
          },
          style,
        ]}
        {...props}
      />
    </TextClassContext.Provider>
  );
}
function AlertTitle(props: React.ComponentProps<typeof Text>) {
  return <Text variant="large" {...props} />;
}
function AlertDescription(props: React.ComponentProps<typeof Text>) {
  return <Text variant="muted" {...props} />;
}
export { Alert, AlertTitle, AlertDescription };
