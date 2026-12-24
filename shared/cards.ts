import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const htmlLimit = 1_000_000;
export const stateLimit = 16 * 1024;
export const cardId = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/);
export const reference = z.strictObject({
  id: cardId,
  version: z.number().int().positive(),
  key: z.string().regex(/^[a-f0-9]{64}$/),
  title: z.string().trim().min(1).max(250).optional(),
  mode: z.literal("wide").optional(),
});
export type Reference = z.infer<typeof reference>;

export const stateInput = z.strictObject({
  modelContent: z.json().optional(),
  privateContent: z.json().optional(),
});
export const state = stateInput.required();
export type State = z.infer<typeof state>;

export const followUp = z.strictObject({
  prompt: z.string().min(1).max(16_384).refine((text) => text.trim().length > 0),
  title: z.string().max(250).optional(),
});
const address = z.strictObject({ agentId: z.string().min(1).max(256), card: reference });
const accepted = z.object({ ok: z.literal(true) });

const dataBindings = z.record(z.string(), z.object({ type: z.literal("json"), value: z.json() }));
export type DataBindings = z.infer<typeof dataBindings>;

export type ConfirmedMessage = z.infer<typeof followUp>;

export const readCard = defineRpc({
  name: "chathtml.read",
  input: address,
  output: z.object({
    html: z.string(), state: state.nullable(), current: z.boolean(), stateModelContext: z.boolean(),
    bindings: dataBindings.optional(),
    receipt: followUp.nullable().optional(),
    conversationTitle: z.string().optional(),
    icon: z.string().optional(),
  }),
});
export const openNative = defineRpc({
  name: "chathtml.native",
  input: z.strictObject({ agentId: address.shape.agentId, messageId: z.string().min(1).max(1024) }),
  output: z.object({
    card: reference, current: z.boolean(), state: state.nullable(), receipt: followUp.nullable(),
    conversationTitle: z.string(),
  }),
});
export const saveState = defineRpc({
  name: "chathtml.save",
  input: address.extend({ state: stateInput }),
  output: accepted,
});
const deliveryStatus = z.enum(["sent", "not_accepted", "queue_unavailable", "unknown", "unavailable"]);
export type DeliveryStatus = z.infer<typeof deliveryStatus>;

export const sendFollowUp = defineRpc({
  name: "chathtml.send",
  input: address.extend({
    requestId: z.uuid(),
    attempt: z.number().int().positive().default(1),
    message: followUp,
  }),
  output: z.object({ status: deliveryStatus }),
});
