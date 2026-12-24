import { useState } from "react";
import { TextInput } from "react-native";
import { useLook } from "./theme";

function Input({ style, onFocus, onBlur, ...props }: React.ComponentProps<typeof TextInput>) {
  const l = useLook();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={l.c.foregroundMuted}
      selectionColor={l.c.accent}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={[
        l.ui,
        l.field,
        { backgroundColor: l.c.surface0, width: "100%", minWidth: 0, paddingHorizontal: 12 },
        focused && { borderColor: l.c.accent },
        props.editable === false && { opacity: 0.5 },
        style,
      ]}
      {...props}
    />
  );
}
export { Input };
