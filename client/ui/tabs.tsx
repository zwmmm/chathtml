import { TextClassContext } from "./text";
import * as TabsPrimitive from "./primitives/tabs";
import { useLook } from "./theme";
const Tabs = TabsPrimitive.Root;
function TabsList(props: React.ComponentProps<typeof TabsPrimitive.List>) {
  const { c } = useLook();
  return (
    <TabsPrimitive.List
      style={{
        alignSelf: "flex-start",
        maxWidth: "100%",
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        backgroundColor: c.surface1,
        borderRadius: 10,
        padding: 3,
        gap: 2,
      }}
      {...props}
    />
  );
}
function TabsTrigger(props: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const { value } = TabsPrimitive.useRootContext();
  const { c } = useLook();
  const active = value === props.value;
  return (
    <TextClassContext.Provider value={{ fontWeight: "500", color: active ? c.foreground : c.foregroundMuted }}>
      <TabsPrimitive.Trigger
        style={{
          minHeight: 38,
          justifyContent: "center",
          alignItems: "center",
          maxWidth: "100%",
          borderRadius: 7,
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderWidth: 1,
          borderColor: active ? c.border : "transparent",
          backgroundColor: active ? c.surface0 : "transparent",
          opacity: props.disabled ? 0.5 : 1,
        }}
        {...props}
      />
    </TextClassContext.Provider>
  );
}
const TabsContent = TabsPrimitive.Content;
export { Tabs, TabsContent, TabsList, TabsTrigger };
