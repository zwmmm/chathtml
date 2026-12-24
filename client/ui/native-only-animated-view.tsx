import { Animated, Platform, Pressable } from "react-native";
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
function NativeOnlyAnimatedView(
  props:
    | (React.ComponentProps<typeof Animated.View> & { as?: "View" })
    | (React.ComponentProps<typeof AnimatedPressable> & { as: "Pressable" })
) {
  if (Platform.OS === "web") return <>{props.children as React.ReactNode}</>;
  if (props.as === "Pressable") {
    const { as, ...rest } = props;
    return <AnimatedPressable {...rest} />;
  }
  const { as, ...rest } = props;
  return <Animated.View {...rest} />;
}
export { NativeOnlyAnimatedView };
