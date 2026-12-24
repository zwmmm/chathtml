import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import { Markdown } from "@getpaseo/plugin/client/ui";
import { useRpc, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import type { RpcOutput } from "@getpaseo/plugin";
import { z } from "zod";
import { followUp, openNative, saveState, type ConfirmedMessage } from "../../shared/cards";
import { ChatCard, nonce, readFont, subscribeFont, useConfirmation } from "../card";
import { useMessages } from "../messages";
import { buttonValue, interpolate, parseRows, valuesFor, type Row, type Reply, type Values } from "./model";
import { Calendar, Chart, Slider, Table, Trace } from "./widgets";
import { appearance, UITheme, type Look } from "../ui/theme";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "../ui/accordion";
import { Badge } from "../ui/badge";
import { parseBlock, renderBlock, type BlockNode } from "./jsx";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Checkbox } from "../ui/checkbox";
import { Icon } from "../ui/icon";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Progress } from "../ui/progress";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { Select, SelectTrigger, SelectContent, SelectValue, SelectItem } from "../ui/select";
import { Separator } from "../ui/separator";
import { Switch } from "../ui/switch";
import { Tabs, TabsList, TabsTrigger } from "../ui/tabs";
import { Text } from "../ui/text";
import { Textarea } from "../ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { Tooltip, TooltipTrigger, TooltipContent } from "../ui/tooltip";

type Props = PluginTimelineItemProps<Reply>;
type Controls = {
  look: Look;
  values: Values;
  rows: Row[];
  change: (id: string, value: Values[string]) => void;
  reset: () => void;
  send?: (message: ConfirmedMessage) => void;
};

function BlockView({ node, controls }: { node: BlockNode; controls: Controls }) {
  const [width, setWidth] = useState(0);
  if (node.type === "icon") return <Icon name={node.name} />;
  if (node.type !== "layout") return <Control row={node} controls={controls} jsx />;
  const { layout, children, gap, min, cols, between } = node;
  const columns = cols ?? Math.max(1, Math.min(children.length, Math.floor((width + gap) / (min + gap))));
  return (
    <View
      style={{
        width: "100%",
        gap,
        flexDirection: layout === "Stack" ? "column" : "row",
        flexWrap: layout === "Stack" ? "nowrap" : "wrap",
        alignItems: layout === "Row" ? "center" : "stretch",
        justifyContent: between ? "space-between" : "flex-start",
      }}
      onLayout={layout === "Grid" ? (e) => setWidth(e.nativeEvent.layout.width) : undefined}
    >
      {children.map((item, i) => (
        <View
          key={i}
          style={{
            maxWidth: "100%",
            minWidth: 0,
            ...(layout === "Grid"
              ? { width: width ? Math.max(0, (width - gap * (columns - 1)) / columns) : "100%" }
              : layout === "Row"
              ? { flexShrink: 1 }
              : {}),
          }}
        >
          <BlockView node={item} controls={controls} />
        </View>
      ))}
    </View>
  );
}

function Control({ row, controls, jsx = false }: { row: Row; controls: Controls; jsx?: boolean }) {
  const { look: l, values, change, send, reset } = controls;
  const [index, setIndex] = useState(0);

  const current = "id" in row ? (jsx ? row.value ?? values[row.id] : values[row.id]) : undefined;
  const format = (v: Values[string]) => (jsx ? String(v) : interpolate(v, values));
  if (!jsx && "when" in row && row.when && ["0", "false", "", "—"].includes(format(row.when))) return null;
  const full = { width: "100%" as const, gap: 6 };
  switch (row.type) {
    case "error":
      return (
        <Text style={[l.small, { color: l.c.statusWarning }]}>
          {jsx ? l.t("invalidJSX") : row.line ? l.t("invalidRow", { line: row.line }) : l.t("limit")}
        </Text>
      );
    case "divider":
      return <Separator />;
    case "badge":
      return (
        <Badge variant="secondary">
          {row.icon && <Icon name={row.icon} />}
          <Text selectable>{format(row.text)}</Text>
        </Badge>
      );
    case "heading":
    case "caption":
    case "code":
    case "text":
      return (
        <View style={[full, { flexDirection: "row", alignItems: "center" }]}>
          {row.icon && <Icon name={row.icon} color={l.c.accent} size={l.ui.fontSize + 3} />}
          <Text
            selectable
            variant={
              row.type === "heading" ? "h3" : row.type === "code" ? "code" : row.type === "caption" ? "muted" : "p"
            }
          >
            {format(row.text)}
          </Text>
        </View>
      );
    case "tooltip":
      return (
        <Tooltip>
          <TooltipTrigger accessibilityLabel={l.t("hint")} hitSlop={10}>
            <Icon name="Info" size={18} color={l.c.foregroundMuted} />
          </TooltipTrigger>
          <TooltipContent>
            <Text>{format(row.text)}</Text>
          </TooltipContent>
        </Tooltip>
      );
    case "metric":
      return (
        <View style={{ ...(!jsx && { flexGrow: 1, flexBasis: 125 }), minWidth: 0, maxWidth: "100%", gap: 4 }}>
          <Text style={l.small}>{row.label}</Text>
          <Text style={l.metric}>
            {format(row.value)}
            <Text style={l.small}>{row.unit ? " " + row.unit : ""}</Text>
          </Text>
        </View>
      );
    case "progress": {
      const value = format(row.value);
      return (
        <View style={full}>
          <Text>
            {row.label} · {value}
            {row.unit}
          </Text>
          <Progress accessibilityLabel={row.label} value={Number(value)} max={row.max} />
        </View>
      );
    }
    case "slider":
      return (
        <View style={full}>
          <Slider row={row} look={l} value={Number(current)} change={(n) => change(row.id, n)} />
        </View>
      );
    case "switch":
    case "checkbox": {
      const Toggle = row.type === "switch" ? Switch : Checkbox;
      return (
        <View style={full}>
          <Toggle checked={!!current} accessibilityLabel={row.label} onCheckedChange={(v) => change(row.id, v)}>
            <Text>{row.label}</Text>
          </Toggle>
        </View>
      );
    }
    case "tabs":
    case "radio":
    case "chips":
    case "select": {
      const value = String(current);
      const choose = (v: string | undefined) => {
        if (v !== undefined) change(row.id, v);
      };
      return (
        <View style={full}>
          {row.label && <Label>{row.label}</Label>}
          {row.type === "tabs" ? (
            <Tabs value={value} onValueChange={choose}>
              <TabsList accessibilityLabel={row.label}>
                {row.options.map((v, i) => (
                  <TabsTrigger key={i} value={v}>
                    <Text>{v}</Text>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          ) : row.type === "radio" ? (
            <RadioGroup accessibilityLabel={row.label} value={value} onValueChange={choose}>
              {row.options.map((v, i) => (
                <RadioGroupItem key={i} value={v}>
                  <Text>{v}</Text>
                </RadioGroupItem>
              ))}
            </RadioGroup>
          ) : row.type === "chips" ? (
            <ToggleGroup type="single" accessibilityLabel={row.label} value={value} onValueChange={choose}>
              {row.options.map((v, i) => (
                <ToggleGroupItem key={i} value={v}>
                  <Text>{v}</Text>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          ) : (
            <Select value={{ value, label: value }} onValueChange={(v) => choose(v?.value)}>
              <SelectTrigger accessibilityLabel={row.label}>
                <SelectValue placeholder={row.label} />
              </SelectTrigger>
              <SelectContent>
                {row.options.map((v, i) => (
                  <SelectItem key={i} value={v} label={v} />
                ))}
              </SelectContent>
            </Select>
          )}
        </View>
      );
    }
    case "input":
    case "textarea":
    case "number":
    case "date":
    case "time": {
      const Field = row.type === "textarea" ? Textarea : Input;
      return (
        <View style={full}>
          {row.label && <Label>{row.label}</Label>}
          <Field
            accessibilityLabel={row.label}
            value={String(current)}
            placeholder={
              row.placeholder ?? (row.type === "date" ? "YYYY-MM-DD" : row.type === "time" ? "HH:MM" : undefined)
            }
            maxLength={2048}
            keyboardType={row.type === "number" ? "decimal-pad" : "default"}
            onChangeText={(text) => change(row.id, text)}
          />
        </View>
      );
    }
    case "accordion":
      return (
        <Accordion style={full} type="single" collapsible>
          <AccordionItem value="details">
            <AccordionTrigger>
              <Text>{row.label}</Text>
            </AccordionTrigger>
            <AccordionContent>
              {row.items.map((s, i) => (
                <Text key={i} variant="p">
                  {format(s)}
                </Text>
              ))}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      );
    case "carousel":
      return (
        <View style={full}>
          <Button
            variant="outline"
            label={row.label + " · " + (index + 1) + "/" + row.items.length}
            onPress={() => setIndex((index + 1) % row.items.length)}
          />
          <Text variant="p">{format(row.items[index] ?? row.items[0])}</Text>
        </View>
      );
    case "chart":
    case "table": {
      const rows = row.rows.map((cells) => cells.map(format));
      return (
        <View style={full}>
          {row.type === "table" ? (
            <Table look={l} row={{ ...row, rows }} />
          ) : (
            <Chart look={l} row={{ ...row, rows }} />
          )}
        </View>
      );
    }
    case "calendar":
      return (
        <View style={full}>
          <Calendar look={l} row={row} />
        </View>
      );
    case "stacktrace":
    case "flame":
    case "timeline":
      return (
        <View style={full}>
          <Trace look={l} row={row} />
        </View>
      );
    case "button": {
      const next = jsx ? (row.disabled ? undefined : row.value) : buttonValue(row, controls.rows, values);
      return (
        <Button
          label={format(row.label)}
          variant={row.variant}
          disabled={next === undefined}
          onPress={() => {
            if (next !== undefined) change(row.target, next);
          }}
        />
      );
    }
    case "reset":
      return <Button variant="outline" label={row.label} onPress={reset} />;
    case "send": {
      const message = followUp.safeParse({ prompt: format(row.prompt), title: row.label });
      return (
        <Button
          variant="primary"
          label={row.label}
          disabled={!send || !message.success}
          onPress={() => {
            if (message.success) send?.(message.data);
          }}
        />
      );
    }
  }
}

const stored = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]));
export function NativeReply(props: Props) {
  const { messageId, streaming } = props.item.data;
  const key = messageId || (streaming ? "" : "time-" + props.timestamp.getTime());
  return <Message key={JSON.stringify([props.host.id, props.agentId, messageId])} {...props} messageId={key} />;
}

function Message(props: Props & { messageId: string }) {
  const {
    agentId,
    theme,
    messageId,
    item: {
      data: { parts },
    },
  } = props;
  const font = useSyncExternalStore(subscribeFont, readFont, () => "");
  const { t } = useMessages();
  const look = appearance(theme, font, t);
  const open = useRpc(openNative);
  const save = useRpc(saveState);
  const rpc = useRef({ open, save });
  rpc.current = { open, save };
  const [session, setSession] = useState<RpcOutput<typeof openNative>>();
  const [changes, setChanges] = useState<Values>({});
  const [receipt, setReceipt] = useState<ConfirmedMessage | null>(null);
  const [error, setError] = useState<"" | "restoreFailed" | "choicesFailed">("");
  const dirty = useRef(false);
  const tail = useRef(Promise.resolve());
  const { ask, modal } = useConfirmation(
    agentId,
    session?.card,
    theme,
    session?.conversationTitle ?? agentId,
    setReceipt
  );

  useEffect(() => {
    if (!messageId) return;
    let live = true;
    void rpc.current
      .open({ agentId, messageId })
      .then((snapshot) => {
        if (!live) return;
        const saved = stored.safeParse(snapshot.state?.privateContent);
        if (saved.success) setChanges((current) => ({ ...saved.data, ...current }));
        setReceipt(snapshot.receipt);
        setSession(snapshot);
      })
      .catch(() => {
        if (live) setError("restoreFailed");
      });
    return () => {
      live = false;
    };
  }, [agentId, messageId]);

  const flush = useRef<() => void>(() => {});
  useEffect(() => () => flush.current(), []);
  useEffect(() => {
    if (!dirty.current || !session?.current) return;
    const persist = () => {
      tail.current = tail.current.then(async () => {
        try {
          await rpc.current.save({ agentId, card: session.card, state: { privateContent: changes } });
          setError("");
        } catch {
          setError("choicesFailed");
        }
      });
    };
    flush.current = () => {
      dirty.current = false;
      flush.current = () => {};
      persist();
    };
    const timer = setTimeout(flush.current, 180);
    return () => clearTimeout(timer);
  }, [agentId, changes, session]);

  const blocks = useMemo(() => parseRows(parts), [parts]);
  const programs = useMemo(
    () => parts.flatMap((part) => (part.kind === "jsx" ? [parseBlock(part.data.source, part.data.pending)] : [])),
    [parts]
  );
  const state = { ...changes };
  const regions = programs.map((program, index) => renderBlock(program, index, state));
  const controls: Controls = {
    look,
    values: valuesFor(blocks, changes),
    rows: blocks.flat(),
    change: (id, value) => {
      dirty.current = true;
      setChanges((prev) => ({ ...prev, [id]: value }));
    },
    reset: () => {
      dirty.current = true;
      setChanges({});
    },
    send: session?.current
      ? (message) => ask({ type: "send", id: 1, message, requestId: nonce(), attempt: 1 })
      : undefined,
  };
  let block = 0,
    region = 0;
  return (
    <UITheme.Provider value={look}>
      <View style={{ gap: 12 }}>
        {parts.map((part, i) => {
          if (part.kind === "markdown") return <Markdown key={i}>{part.data.text}</Markdown>;
          if (part.kind === "card")
            return (
              <ChatCard key={i} {...props} item={{ type: "plugin", kind: "card", version: 1, data: part.data }} />
            );
          if (part.kind === "jsx") {
            const node = regions[region++];
            return (
              <Card key={i} style={{ padding: props.layout.compact ? 12 : 16 }}>
                {node ? (
                  <BlockView node={node} controls={{ ...controls, values: state }} />
                ) : (
                  <Text variant="muted">{part.data.pending ? t("generating") : t("empty")}</Text>
                )}
              </Card>
            );
          }
          const rows = blocks[block++];
          return (
            <Card
              key={i}
              style={{
                padding: props.layout.compact ? 12 : 16,
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 12,
                alignItems: "center",
              }}
            >
              {rows.length === 0 && (
                <Text style={look.small}>{part.data.pending ? t("generating") : t("empty")}</Text>
              )}
              {rows.map((row, j) => (
                <Control key={j} row={row} controls={controls} />
              ))}
            </Card>
          );
        })}
        {receipt && (
          <Text selectable style={look.small}>
            {t("sent")} · {receipt.prompt}
          </Text>
        )}
        {error && <Text style={[look.small, { color: look.c.statusWarning }]}>{t(error)}</Text>}
        {modal}
      </View>
    </UITheme.Provider>
  );
}
