import { z } from "zod";
import { reference } from "../../shared/cards";

export const nativeReply = z.object({
  messageId: z.string().optional(),
  streaming: z.boolean(),
  parts: z.array(
    z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("markdown"), data: z.object({ text: z.string() }) }),
      z.object({ kind: z.literal("card"), data: z.union([reference, z.object({ pending: z.literal(true) })]) }),
      z.object({ kind: z.enum(["ui", "jsx"]), data: z.object({ source: z.string(), pending: z.boolean() }) }),
    ])
  ),
});
export type Reply = z.infer<typeof nativeReply>;
export const charts = [
  "line",
  "area",
  "stackedArea",
  "bar",
  "horizontalBar",
  "stackedBar",
  "horizontalStackedBar",
  "stackedBar100",
  "horizontalStackedBar100",
  "sparkline",
  "scatter",
  "pie",
  "histogram",
  "waterfall",
  "heatmap",
  "leaderboard",
  "rankedList",
  "funnel",
  "boxPlot",
  "sankey",
] as const;
const scalar = z.union([z.string().max(4096), z.number(), z.boolean()]);
const name = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9_]{0,47}$/)
  .refine((s) => !(s in Object.prototype));
const label = z.string().max(500);
const rows = z.array(z.array(scalar).min(1).max(16)).min(1).max(100);
const field = { id: name, label };
const options = z.array(label).min(1).max(32);
export const record = z
  .discriminatedUnion("type", [
    z.object({
      type: z.enum(["heading", "text", "caption", "badge", "code", "tooltip"]),
      text: label,
      icon: label.optional(),
    }),
    z.object({ type: z.literal("divider") }),
    z.object({
      type: z.enum(["metric", "progress"]),
      label,
      value: scalar,
      unit: label.optional(),
      max: z.number().positive().optional(),
    }),
    z
      .object({
        type: z.literal("slider"),
        ...field,
        min: z.number(),
        max: z.number(),
        step: z.number().positive().default(1),
        value: z.number(),
        unit: label.optional(),
      })
      .refine((r) => r.max > r.min && r.value >= r.min && r.value <= r.max),
    z.object({
      type: z.enum(["input", "textarea", "number", "date", "time"]),
      ...field,
      value: scalar.optional(),
      placeholder: label.optional(),
    }),
    z.object({ type: z.enum(["switch", "checkbox"]), ...field, value: z.boolean().default(false) }),
    z.object({ type: z.enum(["tabs", "select", "radio", "chips"]), ...field, options, value: label.optional() }),
    z.object({ type: z.literal("table"), columns: options, rows }),
    z.object({
      type: z.literal("chart"),
      kind: z.enum(charts),
      label,
      rows,
      series: options.optional(),
      unit: label.optional(),
      beginning: z.number().optional(),
    }),
    z.object({
      type: z.enum(["calendar", "timeline", "flame", "stacktrace"]),
      label,
      rows,
      view: z.enum(["day", "week", "month"]).optional(),
    }),
    z.object({ type: z.enum(["carousel", "accordion"]), label, items: z.array(label).min(1).max(32) }),
    z.object({ type: z.literal("send"), label, prompt: z.string().min(1).max(4096) }),
    z.object({
      type: z.literal("button"),
      label,
      target: name,
      value: scalar,
      variant: z.enum(["primary", "secondary", "ghost"]).default("secondary"),
      disabled: z.boolean().optional(),
    }),
    z.object({ type: z.literal("reset"), label }),
  ])
  .and(z.object({ when: label.optional() }));
export type Row = z.infer<typeof record> | { type: "error"; line?: number };
export type Values = Record<string, z.infer<typeof scalar>>;

export function parseRows(parts: Reply["parts"]): Row[][] {
  let count = 0;
  const fields = new Set<string>();
  return parts.flatMap((part) => {
    if (part.kind !== "ui") return [];
    const { source, pending } = part.data;
    const lines = source.split("\n");
    const result: Row[] = [];
    for (const [index, line] of lines.entries()) {
      if (!line.trim()) continue;
      if (++count > 96 || line.length > 32768) {
        result.push({ type: "error" });
        break;
      }
      try {
        const item = record.safeParse(JSON.parse(line));
        if (item.success && (!("id" in item.data) || !fields.has(item.data.id))) {
          if ("id" in item.data) fields.add(item.data.id);
          result.push(item.data);
          continue;
        }
      } catch {
        if (pending && index === lines.length - 1) break;
      }
      result.push({ type: "error", line: index + 1 });
    }
    return [result];
  });
}

export function valuesFor(blocks: Row[][], changes: Values): Values {
  const values: Values = {};
  for (const row of blocks.flat()) {
    if (!("id" in row) || Object.hasOwn(values, row.id)) continue;
    values[row.id] = changes[row.id] ?? row.value ?? ("options" in row ? row.options[0] : "");
  }
  return values;
}

// Only numeric arithmetic, comparisons, conditions and scalar field lookups are legal.
function calculate(source: string, values: Values): string {
  const compared = source.replace(/([a-zA-Z]\w*)\s*(==|!=)\s*'([^']*)'/g, (_, id, op, choice) =>
    Object.hasOwn(values, id) ? String(Number((String(values[id]) === choice) === (op === "=="))) : "—"
  );
  const tokens = compared.match(/[a-zA-Z]\w*|\d+(?:\.\d+)?|==|!=|<=|>=|\S/g);
  if (!tokens || tokens.length > 80) return "—";
  let i = 0;
  const ops: Record<string, [number, (a: number, b: number) => number]> = {
    "==": [1, (a, b) => Number(a === b)],
    "!=": [1, (a, b) => Number(a !== b)],
    ">": [1, (a, b) => Number(a > b)],
    "<": [1, (a, b) => Number(a < b)],
    ">=": [1, (a, b) => Number(a >= b)],
    "<=": [1, (a, b) => Number(a <= b)],
    "+": [2, (a, b) => a + b],
    "-": [2, (a, b) => a - b],
    "*": [3, (a, b) => a * b],
    "/": [3, (a, b) => a / b],
  };
  function expr(level = 0): number {
    const token = tokens![i++];
    let value: number;
    if (token === "(") {
      value = expr();
      if (tokens![i++] !== ")") return NaN;
    } else if (token === "-") value = -expr(4);
    else value = Number(Object.hasOwn(values, token) ? values[token] : /^\d/.test(token) ? token : NaN);
    while (Object.hasOwn(ops, tokens![i]) && ops[tokens![i]][0] >= level) {
      const [priority, op] = ops[tokens![i++]];
      const right = expr(priority + 1);
      if (!Number.isFinite(value) || !Number.isFinite(right)) return NaN;
      value = op(value, right);
    }
    if (!level && tokens![i] === "?") {
      i++;
      const yes = expr();
      if (tokens![i++] !== ":") return NaN;
      const no = expr();
      if (!Number.isFinite(value)) return NaN;
      return value ? yes : no;
    }
    return value;
  }
  if (tokens.length === 1 && Object.hasOwn(values, tokens[0])) return String(values[tokens[0]]);
  const n = expr();
  return i === tokens.length && Number.isFinite(n) ? String(Number(n.toFixed(6))) : "—";
}

export function interpolate(value: string | number | boolean, values: Values) {
  return String(value)
    .replace(/\{\{([^{}]+)\}\}/g, (_, expr) => calculate(expr, values))
    .slice(0, 16384);
}

export function buttonValue(button: Extract<Row, { type: "button" }>, rows: Row[], values: Values) {
  const field = rows.find((row) => "id" in row && row.id === button.target);
  if (!field || !("id" in field) || button.disabled) return;
  const next = interpolate(button.value, values);
  if (field.type === "slider") {
    const n = Number(next);
    if (next.trim() && n >= field.min && n <= field.max) return n;
    return;
  }
  if (field.type === "switch" || field.type === "checkbox") {
    if (["true", "1", "false", "0"].includes(next)) return next === "true" || next === "1";
    return;
  }
  if ("options" in field && !field.options.includes(next)) return;
  if (field.type === "number" && next && !Number.isFinite(Number(next))) return;
  if (next.length <= 2048) return next;
}
