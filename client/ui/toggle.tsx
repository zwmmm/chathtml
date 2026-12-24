import * as TogglePrimitive from "./primitives/toggle";
import { TextClassContext } from "./text";
import { useLook, type Look } from "./theme";
import { Icon as ToggleIcon } from "./icon";
function toggleVariants(l: Look, pressed: boolean) {
  return {
    minHeight: 40,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
    maxWidth: "100%",
    backgroundColor: pressed ? l.c.surface2 : l.c.surface0,
    borderWidth: 1,
    borderColor: pressed ? l.c.accent : l.c.border,
  } as const;
}
function Toggle(props: React.ComponentProps<typeof TogglePrimitive.Root>) {
  const l = useLook();
  return (
    <TextClassContext.Provider value={{ fontWeight: "500" }}>
      <TogglePrimitive.Root style={toggleVariants(l, props.pressed)} {...props} />
    </TextClassContext.Provider>
  );
}
export { Toggle, ToggleIcon, toggleVariants };
