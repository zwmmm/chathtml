import { Parser, type Token } from "acorn";
import jsx from "acorn-jsx";
import type { Program, Expression, Node, JSXElement, JSXFragment } from "estree-jsx";
import { record, type Row, type Values } from "./model";

const parser = Parser.extend(jsx({ allowNamespaces: false }));
type Block = Program | "pending" | "error";
type Scalar = Values[string];
export type BlockNode =
  | Row
  | {
      type: "layout";
      layout: "Stack" | "Row" | "Grid";
      gap: number;
      min: number;
      cols?: number;
      between: boolean;
      children: BlockNode[];
    }
  | { type: "icon"; name: string };

const options = { ecmaVersion: 2020, allowReturnOutsideFunction: true } as const;
// Use JSX tokens, not tag-shaped text inside strings, to close just the
// containers around the last complete child while the reply is streaming.
function completePrefix(source: string, tokens: Token[]) {
  const open: string[] = [];
  let start = -1,
    parens = 0,
    end = 0,
    suffix = "";
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    switch (token.type.label) {
      case "(":
        parens++;
        break;
      case ")":
        parens--;
        break;
      case "jsxTagStart":
        start = i;
        break;
      case "jsxTagEnd": {
        if (start < 0 || open.length > 24) return;
        if (tokens[start + 1].type.label === "/") open.pop();
        else if (tokens[i - 1].type.label !== "/") {
          open.push(start + 1 === i ? "" : source.slice(tokens[start + 1].start, tokens[start + 1].end));
          break;
        }
        end = token.end;
        suffix =
          open
            .slice()
            .reverse()
            .map((name) => "</" + name + ">")
            .join("") + ")".repeat(Math.max(0, parens));
      }
    }
  }
  return end ? source.slice(0, end) + suffix : undefined;
}

export function parseBlock(source: string, pending: boolean): Block {
  if (source.length > 32768) return "error";
  const tokens: Token[] = [];
  try {
    const body = parser.parse(source, { ...options, onToken: tokens }) as unknown as Program;
    if (!body.body.some((s) => s.type === "ReturnStatement" && s.argument)) return pending ? "pending" : "error";
    return body;
  } catch {
    if (!pending) return "error";
    const prefix = completePrefix(source, tokens);
    if (prefix) {
      try {
        return parser.parse(prefix, options) as unknown as Program;
      } catch {
        return "pending";
      }
    }
    return "pending";
  }
}

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error("Unsupported ChatHTML expression");
}
function scalar(value: unknown): Scalar {
  check(
    typeof value === "boolean" ||
      (typeof value === "string" && value.length <= 4096) ||
      (typeof value === "number" && Number.isFinite(value))
  );
  return value;
}

const math = new Map<string, (...args: number[]) => number>([
  ["min", Math.min],
  ["max", Math.max],
  ["round", Math.round],
  ["ceil", Math.ceil],
  ["floor", Math.floor],
  ["abs", Math.abs],
  ["sqrt", Math.sqrt],
  ["pow", Math.pow],
]);
const tags = new Map(
  Object.entries({
    Heading: "heading",
    Text: "text",
    Caption: "caption",
    Code: "code",
    Badge: "badge",
    Tooltip: "tooltip",
    Divider: "divider",
    Metric: "metric",
    Progress: "progress",
    Slider: "slider",
    Input: "input",
    Textarea: "textarea",
    DatePicker: "date",
    TimePicker: "time",
    Checkbox: "checkbox",
    Switch: "switch",
    Select: "select",
    Tabs: "tabs",
    Radio: "radio",
    Chips: "chips",
    Button: "button",
    Send: "send",
    Reset: "reset",
    Chart: "chart",
    Table: "table",
    Carousel: "carousel",
    Accordion: "accordion",
    Calendar: "calendar",
    Timeline: "timeline",
    Flame: "flame",
    Stacktrace: "stacktrace",
  })
);

// Expressions produce data only. Calls cannot resolve properties on JS objects
// or reach the host. Event bindings describe a single state update.
export function renderBlock(block: Block, region: number, state: Values): BlockNode | null {
  if (block === "pending") return null;
  const error = { type: "error" } as const;
  if (block === "error") return error;
  const variables = new Map<string, unknown>();
  const setters = new Map<string, string>();
  let budget = 4096;
  let count = 0;
  let local = 0;
  function read(node: Node): unknown {
    check(--budget >= 0);
    switch (node.type) {
      case "Literal":
        return scalar(node.value);
      case "Identifier":
        check(variables.has(node.name));
        return variables.get(node.name);
      case "ArrayExpression":
        check(node.elements.length <= 100);
        return node.elements.map((v) => {
          check(v);
          return read(v);
        });
      case "TemplateLiteral": {
        let s = node.quasis[0].value.cooked ?? "";
        for (let i = 0; i < node.expressions.length; i++)
          s = String(scalar(s + scalar(read(node.expressions[i])) + (node.quasis[i + 1].value.cooked ?? "")));
        return s;
      }
      case "UnaryExpression": {
        const v = scalar(read(node.argument));
        if (node.operator === "!") return !v;
        check(node.operator === "-" || node.operator === "+");
        return scalar(node.operator === "-" ? -Number(v) : Number(v));
      }
      case "ConditionalExpression":
        return read(scalar(read(node.test)) ? node.consequent : node.alternate);
      case "LogicalExpression": {
        const left = scalar(read(node.left));
        check(node.operator === "&&" || node.operator === "||");
        return node.operator === "&&" ? left && read(node.right) : left || read(node.right);
      }
      case "BinaryExpression": {
        const a = scalar(read(node.left)),
          b = scalar(read(node.right));
        const x = Number(a),
          y = Number(b);
        switch (node.operator) {
          case "+":
            return scalar(typeof a === "string" || typeof b === "string" ? String(a) + String(b) : x + y);
          case "-":
            return scalar(x - y);
          case "*":
            return scalar(x * y);
          case "/":
            return scalar(x / y);
          case "%":
            return scalar(x % y);
          case "**":
            return scalar(x ** y);
          case "<":
            return x < y;
          case ">":
            return x > y;
          case "<=":
            return x <= y;
          case ">=":
            return x >= y;
          case "===":
            return a === b;
          case "!==":
            return a !== b;
          case "==":
            return a == b;
          case "!=":
            return a != b;
        }
        break;
      }
      case "CallExpression": {
        const fn = node.callee;
        check(fn.type === "MemberExpression" && !fn.computed && fn.property.type === "Identifier");
        const args = node.arguments.map((arg) => Number(scalar(read(arg))));
        if (fn.property.name === "toFixed") {
          const digits = args[0] ?? 0;
          check(Number.isInteger(digits) && digits >= 0 && digits <= 12);
          return Number(scalar(read(fn.object))).toFixed(digits);
        }
        check(fn.object.type === "Identifier" && fn.object.name === "Math");
        const op = math.get(fn.property.name);
        check(op);
        return scalar(op(...args));
      }
    }
    throw new Error("Unsupported expression");
  }

  function declare(id: Node, init: Expression) {
    if (id.type === "Identifier") {
      variables.set(id.name, read(init));
      return;
    }
    check(id.type === "ArrayPattern" && init.type === "CallExpression" && init.callee.type === "Identifier");
    const [binding, setter] = id.elements;
    check(binding?.type === "Identifier" && id.elements.length <= 2);
    const shared = init.callee.name === "useValue";
    check((shared || init.callee.name === "useState") && init.arguments.length === (shared ? 2 : 1));
    const key = shared ? read(init.arguments[0]) : region + "_" + local++;
    check(typeof key === "string" && (!shared || /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)));
    const field = shared ? "v_" + key : "local_" + key;
    const initial = scalar(read(init.arguments[shared ? 1 : 0]));
    if (!Object.hasOwn(state, field)) state[field] = initial;
    variables.set(binding.name, state[field]);
    if (setter) {
      check(setter.type === "Identifier");
      setters.set(setter.name, field);
    }
  }
  function action(node: Expression) {
    check(node.type === "ArrowFunctionExpression" && !node.async && !node.params.length);
    const call = node.body;
    check(call.type === "CallExpression" && call.callee.type === "Identifier" && call.arguments.length === 1);
    const target = setters.get(call.callee.name);
    check(target);
    return { target, value: scalar(read(call.arguments[0])) };
  }
  function element(node: JSXElement | JSXFragment, depth: number): BlockNode {
    check(++count <= 96 && depth <= 16);
    const opening = node.type === "JSXElement" ? node.openingElement : null;
    check(!opening || opening.name.type === "JSXIdentifier");
    const tag = opening?.name.type === "JSXIdentifier" ? opening.name.name : "Stack";
    const props: Record<string, unknown> = Object.create(null);
    let update: ReturnType<typeof action> | undefined;
    for (const a of opening?.attributes ?? []) {
      check(a.type === "JSXAttribute" && a.name.type === "JSXIdentifier");
      const key = a.name.name;
      const expr = a.value?.type === "JSXExpressionContainer" ? a.value.expression : a.value;
      if (key === "onChange") {
        check(expr?.type === "Identifier" && setters.has(expr.name));
        props.id = setters.get(expr.name);
      } else if (key === "onClick") {
        check(tag === "Button" && expr && expr.type !== "JSXEmptyExpression");
        update = action(expr);
      } else {
        check(!key.startsWith("on") && !["id", "target", "__proto__", "constructor", "prototype"].includes(key));
        props[key] = expr ? read(expr) : true;
      }
    }
    const children: BlockNode[] = [];
    let text = "";
    function child(c: Node) {
      if (c.type === "JSXElement" || c.type === "JSXFragment") {
        try {
          children.push(element(c, depth + 1));
        } catch (e) {
          if (count > 96 || depth >= 16 || budget < 0) throw e;
          children.push(error);
        }
      } else if (c.type === "JSXText") text += c.value.replace(/\s*\n\s*/g, " ");
      else if (c.type === "JSXExpressionContainer") child(c.expression);
      else if (c.type === "ConditionalExpression") child(scalar(read(c.test)) ? c.consequent : c.alternate);
      else if (c.type === "LogicalExpression" && c.operator === "&&") {
        if (scalar(read(c.left))) child(c.right);
      } else if (c.type !== "JSXEmptyExpression" && !(c.type === "Literal" && c.value === null))
        text += String(scalar(read(c)));
      check(text.length <= 4096);
    }
    for (const c of node.children) {
      check(c.type !== "JSXSpreadChild");
      child(c);
    }
    text = text.trim();
    if (tag === "Stack" || tag === "Grid" || tag === "Row") {
      check(!text);
      const { gap = 10, min = 118, cols } = props;
      check(typeof gap === "number" && gap >= 0 && gap <= 48 && typeof min === "number" && min > 0 && min <= 1024);
      check(cols === undefined || (typeof cols === "number" && Number.isInteger(cols) && cols >= 1 && cols <= 6));
      return { type: "layout", layout: tag, gap, min, cols, between: props.justify === "between", children };
    }
    check(!children.length);
    if (tag === "Icon") {
      check(typeof props.name === "string");
      return { type: "icon", name: props.name };
    }
    const type = tags.get(tag);
    check(type);
    if (tag === "Chart" && Array.isArray(props.data)) {
      const labels = props.labels;
      props.rows = props.data.map((v, i) => [Array.isArray(labels) ? labels[i] : String(i + 1), v]);
    }
    if (tag === "Button") {
      check(update);
      Object.assign(props, update);
    }

    if (tag === "Switch" || tag === "Checkbox") props.value = props.checked ?? props.value;
    if (tag === "Input" && typeof props.type === "string" && ["number", "date", "time"].includes(props.type))
      return record.parse({ ...props, type: props.type });
    if (tag === "Progress" || tag === "Select" || tag === "Tabs" || tag === "Radio" || tag === "Chips")
      props.label ??= "";
    if (text) {
      if (["button", "send", "reset"].includes(type)) props.label = text;
      else props.text = text;
    }
    return record.parse({ ...props, type });
  }
  try {
    for (const statement of block.body) {
      if (statement.type === "VariableDeclaration" && statement.kind === "const") {
        for (const d of statement.declarations) {
          check(d.init);
          declare(d.id, d.init);
        }
      } else if (statement.type === "ReturnStatement") {
        const root = statement.argument;
        check(root && (root.type === "JSXElement" || root.type === "JSXFragment"));
        return element(root, 0);
      } else check(statement.type === "EmptyStatement");
    }
    return null;
  } catch {
    return error;
  }
}
