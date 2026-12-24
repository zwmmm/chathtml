import { Icon as PaseoIcon } from "@getpaseo/plugin/client/ui";
import { useLook } from "./theme";
function Icon({ name, size = 16, color }: { name: string; size?: number; color?: string }) {
  const l = useLook();
  return <PaseoIcon name={name} size={size} color={color ?? l.c.foreground} />;
}
export { Icon };
