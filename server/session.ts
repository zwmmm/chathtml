import { defineAgentTool, type AgentToolDefinition, type PluginSessionOpenRequest } from "@getpaseo/plugin/server";
import { z } from "zod";
import { chathtmlInventory, loadSkill } from "./skill";
import { visualizeInventory } from "./visualize";

const readName = "chathtml_read_skill";

export async function sessionGuidance(
  request: PluginSessionOpenRequest,
  register: AgentToolDefinition | undefined,
  packageDirectory: string | null,
) {
  const { appendSystemPrompt, tools: canUseTools, disabledTools } = request.capabilities;
  const tools: AgentToolDefinition[] = [];
  let guidance: string | undefined;

  if (packageDirectory && canUseTools && !disabledTools.includes(readName)) {
    tools.push(defineAgentTool({
      name: readName,
      description: "Read ChatHTML by default. For complex or requested HTML use visualize or a relative chapter path.",
      input: z.strictObject({
        skill: z.enum(["chathtml", "visualize"]).optional(),
        path: z.string().max(240).optional(),
      }),
      async execute({ skill, path }, { signal }) {
        const name = skill ?? (path === undefined ? "chathtml" : "visualize");
        const bundle = await loadSkill(packageDirectory, name === "chathtml" ? chathtmlInventory : visualizeInventory);
        if (!bundle) return { text: "ChatHTML guide unavailable.", isError: true };
        return { text: await bundle.read(path, signal) };
      },
    }));
    if (appendSystemPrompt) {
      guidance = "For interactive chat previews or controls call chathtml_read_skill() unless already loaded.";
    }
  } else if (packageDirectory && appendSystemPrompt && request.labels["chathtml/local-skill-readable"] === "true") {
    const skill = await loadSkill(packageDirectory, chathtmlInventory).catch(() => null);
    if (skill) guidance = "For in-chat interactive previews or controls, read the ChatHTML skill at " + JSON.stringify(skill.entry) + ".";
  }

  if (register) tools.push(register);
  return { tools, guidance };
}
