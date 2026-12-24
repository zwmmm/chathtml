import * as LabelPrimitive from "./primitives/label";
import { useLook } from "./theme";
function Label({ style, ...props }: React.ComponentProps<typeof LabelPrimitive.Text>) {
  const l = useLook();
  return <LabelPrimitive.Text style={[l.small, { fontWeight: "500" }, style]} {...props} />;
}
export { Label };
