import * as AccordionPrimitive from "./primitives/accordion";
import { Icon } from "./icon";
import { useLook } from "./theme";
import { TextClassContext } from "./text";

const Accordion = AccordionPrimitive.Root;
function AccordionItem({ style, ...props }: React.ComponentProps<typeof AccordionPrimitive.Item>) {
  const { c } = useLook();
  return <AccordionPrimitive.Item style={[{ borderBottomWidth: 1, borderColor: c.border }, style]} {...props} />;
}
function AccordionTrigger({
  children,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Trigger> & { children?: React.ReactNode }) {
  const { isExpanded } = AccordionPrimitive.useItemContext();
  return (
    <TextClassContext.Provider value={{ fontWeight: "500" }}>
      <AccordionPrimitive.Header>
        <AccordionPrimitive.Trigger
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            minHeight: 44,
            gap: 12,
          }}
          {...props}
        >
          {children}
          <Icon name={isExpanded ? "ChevronUp" : "ChevronDown"} />
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Header>
    </TextClassContext.Provider>
  );
}
function AccordionContent({ style, ...props }: React.ComponentProps<typeof AccordionPrimitive.Content>) {
  return <AccordionPrimitive.Content style={[{ paddingBottom: 12, gap: 6 }, style]} {...props} />;
}
export { Accordion, AccordionItem, AccordionTrigger, AccordionContent };
