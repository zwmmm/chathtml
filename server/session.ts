import { defineAgentTool, type AgentToolDefinition, type PluginSessionOpenRequest } from "@getpaseo/plugin/server";
import { z } from "zod";
import type { SkillBundle } from "./skill";

const intent = "Default to text, Markdown tables or static Mermaid. Use one ChatHTML card when in-chat interaction clearly improves understanding (such as dragging a seat count to compare costs), or when the user explicitly requests an in-chat HTML preview. Ordinary answers, tables and static relationship diagrams need neither the full guide nor a card. Follow explicit tool choices and project rules. Leave existing Artideck work, formal deliverables, share links and reviews to Artideck. If its workflow includes temporary controls, defer to it. If independent delivery is unclear and changes the outcome, ask. Show each result once.";

const readName = "chathtml_read_skill";

export function sessionGuidance(
  request: PluginSessionOpenRequest,
  register: AgentToolDefinition | undefined,
  skill: SkillBundle | null,
) {
  const capabilities = request.capabilities;
  const append = capabilities.appendSystemPrompt;
  const local = skill && request.labels["chathtml/local-skill-readable"] === "true";
  const canRead = skill && capabilities.tools && !capabilities.disabledTools.includes(readName);
  const guide = local && append
    ? " Read " + JSON.stringify(skill.entry) + " only when needed."
    : "";
  const toolHint = canRead ? " Call chathtml_read_skill if the guide path is unavailable." : "";
  const tools: AgentToolDefinition[] = [];

  if (canRead) {
    tools.push(defineAgentTool({
      name: readName,
      description: intent + " Read the package guide before authoring when this version is not already in context. Omit path for the main guide, or select a relative Markdown guide linked from it.",
      input: z.strictObject({ path: z.string().max(240).optional() }),
      async execute({ path }, { signal }) {
        return { text: await skill.read(path, signal) };
      },
    }));
  }

  const registerHint = register
    ? " Register the complete fragment with chathtml_register, then emit its exact reference in the final reply."
    : " Registration is unavailable. Answer normally and omit ChatHTML references.";
  if (register) {
    const readBeforeAuthoring = canRead
      ? " Before authoring, use chathtml_read_skill if the verified guide is not already in context."
      : guide;
    tools.push({ ...register, description: intent + readBeforeAuthoring + " " + register.description });
  }

  const guidance = append && (guide || canRead || register)
    ? intent + guide + (guide ? toolHint : canRead ? " Use chathtml_read_skill only when needed for authoring." : "") + registerHint
    : undefined;
  return { tools, guidance };
}
