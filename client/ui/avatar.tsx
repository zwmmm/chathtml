import * as AvatarPrimitive from "./primitives/avatar";
import { useLook } from "./theme";
function Avatar({ style, ...props }: React.ComponentProps<typeof AvatarPrimitive.Root>) {
  return (
    <AvatarPrimitive.Root
      style={[{ height: 36, width: 36, borderRadius: 18, overflow: "hidden" }, style]}
      {...props}
    />
  );
}
function AvatarImage({ style, ...props }: React.ComponentProps<typeof AvatarPrimitive.Image>) {
  return <AvatarPrimitive.Image style={[{ width: "100%", height: "100%" }, style]} {...props} />;
}
function AvatarFallback({ style, ...props }: React.ComponentProps<typeof AvatarPrimitive.Fallback>) {
  const { c } = useLook();
  return (
    <AvatarPrimitive.Fallback
      style={[{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.surface2 }, style]}
      {...props}
    />
  );
}
export { Avatar, AvatarImage, AvatarFallback };
