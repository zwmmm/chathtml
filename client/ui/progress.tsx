import * as ProgressPrimitive from "./primitives/progress";
import { useLook } from "./theme";
function Progress({ value, max = 100, style, ...props }: React.ComponentProps<typeof ProgressPrimitive.Root>) {
  const { c } = useLook();
  const current = Math.min(max, Math.max(0, value || 0));
  return (
    <ProgressPrimitive.Root
      value={current}
      max={max}
      style={[
        { backgroundColor: c.surface2, height: 8, overflow: "hidden", borderRadius: 4, width: "100%" },
        style,
      ]}
      {...props}
    >
      <ProgressPrimitive.Indicator
        style={{ backgroundColor: c.accent, height: "100%", borderRadius: 4, width: `${(current / max) * 100}%` }}
      />
    </ProgressPrimitive.Root>
  );
}
export { Progress };
