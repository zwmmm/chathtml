import * as SeparatorPrimitive from "./primitives/separator";
import { useLook } from "./theme";
function Separator({
  orientation = "horizontal",
  decorative = true,
  style,
  ...props
}: React.ComponentProps<typeof SeparatorPrimitive.Root>) {
  const { c } = useLook();
  return (
    <SeparatorPrimitive.Root
      orientation={orientation}
      decorative={decorative}
      style={[
        { backgroundColor: c.border },
        orientation === "horizontal" ? { width: "100%", height: 1 } : { height: "100%", width: 1 },
        style,
      ]}
      {...props}
    />
  );
}
export { Separator };
