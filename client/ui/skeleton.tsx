import { View } from "react-native";
import { useLook } from "./theme";
function Skeleton({ style, ...props }: React.ComponentProps<typeof View>) {
  const { c } = useLook();
  return <View style={[{ height: 16, borderRadius: 6, backgroundColor: c.surface2 }, style]} {...props} />;
}
export { Skeleton };
