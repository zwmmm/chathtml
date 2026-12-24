import { Input } from "./input";
function Textarea({ style, multiline = true, ...props }: React.ComponentProps<typeof Input>) {
  return <Input multiline={multiline} style={[{ minHeight: 84, textAlignVertical: "top" }, style]} {...props} />;
}
export { Textarea };
