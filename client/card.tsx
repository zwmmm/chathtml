import { useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { openExternalUrl, useRpc, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { HtmlFrame, Icon, Modal, copyText, type HtmlFrameHandle } from "@getpaseo/plugin/client/ui";
import type { RpcOutput } from "@getpaseo/plugin";
import { z } from "zod";
import { followUp, readCard, saveState, sendFollowUp, stateInput, type ConfirmedMessage, type DeliveryStatus, type Reference } from "../shared/cards";
import { buildDocument, frameTheme } from "./document";

const request = z.strictObject({
  channel: z.literal("chathtml"),
  type: z.enum(["save", "send", "external"]),
  id: z.number().int().positive(),
  payload: z.unknown(),
});
const externalLink = z.strictObject({ href: z.url({ protocol: /^https?$/ }).max(2048) });
type Confirmation =
  | { id: number; type: "send"; message: z.infer<typeof followUp>; requestId: string; attempt: number }
  | { id: number; type: "external"; href: string };
type CardProps = PluginTimelineItemProps<Reference>;
type Snapshot = RpcOutput<typeof readCard>;

function nonce() {
  // The id is for deduplication, not authorization. Native hosts may not expose randomUUID.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (type) => {
    const random = Math.floor(Math.random() * 16);
    return (type === "x" ? random : (random & 3) | 8).toString(16);
  });
}

function Button({ label, action, color, disabled, backgroundColor, borderColor }: {
  label: string; action: () => void; color: string; disabled?: boolean;
  backgroundColor?: string; borderColor?: string;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={action} disabled={disabled} style={{
      minHeight: 44, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 8,
      borderRadius: 10, backgroundColor, borderColor, borderWidth: borderColor ? 1 : 0,
    }}>
      <Text style={{ color, opacity: disabled ? 0.5 : 1 }}>{label}</Text>
    </Pressable>
  );
}

export function ChatCard(props: CardProps) {
  return <CardInstance key={JSON.stringify([props.host.id, props.agentId, props.item.data.key])} {...props} />;
}

function cardPalette(theme: CardProps["theme"]) {
  return frameTheme(theme).theme === "dark"
    ? { surface: "#181b1a", soft: "#272a29", border: "#393d3b", subtle: "#303432",
        text: "#f1f4f2", secondary: "#b2b8b5", success: "#88d6a9", active: "#7ccba0", onActive: "#11271c" }
    : { surface: "#ffffff", soft: "#f4f4f5", border: "#e4e4e7", subtle: "#eeeef0",
        text: "#1a1a1e", secondary: "#626269", success: "#1c6842", active: "#20744a", onActive: "#ffffff" };
}

function CardInstance({ agentId, item: { data: card }, theme, layout }: CardProps) {
  const read = useRpc(readCard);
  const readRef = useRef(read);
  readRef.current = read;
  const { id, version, key } = card;
  const identity = useMemo(() => ({ id, version, key }), [id, version, key]);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(true);
  const [viewingReceipt, setViewingReceipt] = useState(false);
  const [receipt, setReceipt] = useState<ConfirmedMessage | null>(null);
  const [saved, setSaved] = useState(false);
  const [icon, setIcon] = useState<string>();
  const [conversationTitle, setConversationTitle] = useState(agentId);
  const [loaded, setLoaded] = useState<{ snapshot: Snapshot; document: string } | null>(null);
  const [error, setError] = useState("");
  const firstRead = useRef(true);
  const saveTail = useRef<Promise<void>>(Promise.resolve());
  const saveSequence = useRef(0);
  const appearance = frameTheme(theme);
  const currentAppearance = useRef(appearance);
  currentAppearance.current = appearance;

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    setLoaded(null);
    setError("");
    void saveTail.current.then(() => {
      if (active) return readRef.current({ agentId, card: identity });
    }).then((snapshot) => {
      if (!active || !snapshot) return;
      setIcon(snapshot.icon);
      setSaved(snapshot.state != null);
      setConversationTitle(snapshot.conversationTitle ?? agentId);
      if (firstRead.current) {
        firstRead.current = false;
        if (snapshot.receipt) {
          setReceipt(snapshot.receipt);
          setViewingReceipt(true);
          setExpanded(false);
          setLoaded({ snapshot, document: "" });
          return;
        }
      }
      if (viewingReceipt) {
        if (snapshot.receipt) setReceipt(snapshot.receipt);
        setLoaded({ snapshot, document: "" });
        return;
      }
      setLoaded({
        snapshot, document: buildDocument(
          snapshot.html, snapshot.state, snapshot.current, snapshot.stateModelContext, currentAppearance.current, snapshot.bindings,
        ),
      });
    }).catch(() => {
      if (active) setError("无法读取卡片。请检查连接或引用后重试。");
    });
    return () => { active = false; };
  }, [agentId, identity, attempt, expanded, viewingReceipt]);

  function onSent(message: ConfirmedMessage) {
    setReceipt(message);
    setViewingReceipt(true);
    setExpanded(false);
  }

  const title = card.title ?? card.id;
  const status = viewingReceipt ? "已发送" : saved ? "已保存" : "";
  const summary = viewingReceipt
    ? receipt?.title?.replace(/[\s\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").trim().slice(0, 80)
    : undefined;
  const compact = layout.compact;
  const palette = cardPalette(theme);
  const summaryText = summary ? (
    <Text numberOfLines={1} style={{ color: palette.secondary, fontSize: 13, flexShrink: 1 }}>{summary}</Text>
  ) : null;

  return (
    <View style={{
      width: "100%", maxWidth: card.mode === "wide" && !compact ? 1024 : 720,
      alignSelf: "center", borderColor: palette.border, borderWidth: 1, borderRadius: 16,
      backgroundColor: palette.surface,
    }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        accessibilityLabel={[expanded ? "收起" : "展开", title, status, summary].filter(Boolean).join("，")}
        onPress={() => {
          setLoaded(null);
          setExpanded(!expanded);
        }}
        style={({ pressed }) => ({
          minHeight: compact ? 52 : 58, paddingHorizontal: compact ? 12 : 18, paddingVertical: 8,
          borderRadius: 15, borderBottomLeftRadius: expanded ? 0 : 15, borderBottomRightRadius: expanded ? 0 : 15,
          borderBottomWidth: expanded ? 1 : 0, borderBottomColor: palette.subtle,
          backgroundColor: pressed ? palette.soft : palette.surface,
        })}>
        <View style={{ flexDirection: "row", gap: compact ? 8 : 10, alignItems: "center" }}>
          {icon && <Image accessible={false} source={{ uri: icon }} style={{ width: compact ? 20 : 22, height: compact ? 20 : 22 }} />}
          <Text numberOfLines={1} style={{ color: palette.text, flex: 1, fontSize: compact ? 14 : 15, fontWeight: "600" }}>{title}</Text>
          {!compact && summaryText && (
            <View style={{ flexShrink: 1, maxWidth: "40%", borderRightWidth: 1, borderRightColor: palette.border, paddingRight: 14 }}>
              {summaryText}
            </View>
          )}
          {!!status && <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Icon name={viewingReceipt ? "CircleCheck" : "CloudCheck"} size={15} color={viewingReceipt ? palette.success : palette.secondary} />
            <Text accessibilityLiveRegion="polite"
              style={{ color: viewingReceipt ? palette.success : palette.secondary, fontSize: compact ? 12 : 13 }}>{status}</Text>
          </View>}
          <Icon name={expanded ? "ChevronUp" : "ChevronDown"} size={18} color={palette.secondary} />
        </View>
        {compact && summaryText && <View style={{ marginLeft: 28, marginTop: 2 }}>{summaryText}</View>}
      </Pressable>
      {expanded && (viewingReceipt && receipt
        ? <View style={{
            padding: compact ? 14 : 18, flexDirection: compact ? "column" : "row",
            alignItems: compact ? "flex-start" : "center", gap: 8,
          }}>
            <View style={{ flexShrink: 1, flexGrow: 1 }}>
              <Text style={{ color: palette.secondary, fontSize: 12, marginBottom: 4 }}>已发送到{conversationTitle}</Text>
              <Text selectable style={{ color: palette.text, fontSize: 14, lineHeight: 22 }}>{receipt.prompt}</Text>
            </View>
            {error && <Button label="重试" action={() => setAttempt((value) => value + 1)} color={palette.success} />}
            {loaded && <Button label={loaded.snapshot.current ? "重新调整" : "查看卡片"} action={() => {
              setLoaded(null);
              setViewingReceipt(false);
            }} color={palette.success} />}
          </View>
        : !HtmlFrame
          ? <Text style={{ padding: 12, color: palette.secondary }}>此客户端无法显示 HTML 卡片。</Text>
          : loaded
            ? <LiveFrame key={attempt} agentId={agentId} card={card} theme={theme}
                document={loaded.document} current={loaded.snapshot.current} conversationTitle={conversationTitle}
                retry={() => setAttempt((value) => value + 1)} queueSave={(work) => {
                  const sequence = ++saveSequence.current;
                  setSaved(false);
                  saveTail.current = saveTail.current.then(async () => {
                    if (await work() && saveSequence.current === sequence) setSaved(true);
                  });
                }} onSent={onSent} />
            : <View style={{ padding: 12 }}>
                <Text accessibilityLiveRegion="polite" style={{ color: palette.secondary }}>
                  {error || "正在加载卡片…"}
                </Text>
                {error && <Button label="重试" action={() => setAttempt((value) => value + 1)} color={palette.success} />}
              </View>)}
    </View>
  );
}

function LiveFrame({ agentId, card, theme, document, current, conversationTitle, retry, queueSave, onSent }: {
  agentId: string; card: Reference; theme: CardProps["theme"]; document: string; current: boolean;
  conversationTitle: string; retry: () => void; queueSave: (work: () => Promise<boolean>) => void;
  onSent: (message: ConfirmedMessage) => void;
}) {
  const save = useRpc(saveState);
  const send = useRpc(sendFollowUp);
  const frame = useRef<HtmlFrameHandle>(null);
  const ready = useRef(false);
  const highestId = useRef(0);
  const waiting = useRef<Confirmation | null>(null);
  const confirming = useRef(false);
  const [dialog, setDialog] = useState<Confirmation | null>(null);
  const [busy, setBusy] = useState(false);
  const [frameError, setFrameError] = useState("");
  const [sendError, setSendError] = useState("");
  const [delivery, setDelivery] = useState<DeliveryStatus | null>(null);
  const appearance = frameTheme(theme);
  const appearanceKey = JSON.stringify(appearance);

  useEffect(() => {
    if (ready.current) frame.current?.postMessage({
      channel: "chathtml-host", type: "theme", appearance: JSON.parse(appearanceKey),
    });
  }, [appearanceKey]);

  function reply(id: number, result: boolean, error?: string) {
    frame.current?.postMessage({ channel: "chathtml-host", id, result, ...(error && { error }) });
  }

  function onMessage(value: unknown) {
    if ((value as { channel?: unknown; type?: unknown } | null)?.channel === "chathtml" &&
        (value as { type?: unknown }).type === "ready") {
      ready.current = true;
      frame.current?.postMessage({ channel: "chathtml-host", type: "theme", appearance });
      return;
    }
    const parsed = request.safeParse(value);
    if (!ready.current || !parsed.success || parsed.data.id <= highestId.current) return;
    const { id, type, payload } = parsed.data;
    highestId.current = id;
    if (type === "save") {
      const state = stateInput.safeParse(payload);
      if (!current || !state.success) return reply(id, false, "未保存。历史版本或状态格式不可用。");
      queueSave(async () => {
        try {
          await save({ agentId, card, state: state.data });
          reply(id, true);
          return true;
        } catch {
          reply(id, false, "未保存。请检查连接、状态大小或卡片版本。");
          return false;
        }
      });
      return;
    }
    if (waiting.current) return reply(id, false);
    const message = type === "send" ? followUp.safeParse(payload) : null;
    const link = type === "external" ? externalLink.safeParse(payload) : null;
    if (link?.success) {
      waiting.current = { type: "external", id, href: link.data.href };
    } else if (current && message?.success) {
      waiting.current = { type: "send", id, message: message.data, requestId: nonce(), attempt: 1 };
    } else {
      return reply(id, false, "请求无效或卡片已成为历史版本。");
    }
    setSendError("");
    setDelivery(null);
    setDialog(waiting.current);
  }

  function close(result: boolean, error?: string) {
    const operation = waiting.current;
    waiting.current = null;
    setDialog(null);
    if (operation) reply(operation.id, result, error);
  }

  function dismiss() {
    if (confirming.current) return;
    close(false, delivery === "unknown" ? "送达状态未知，请核对原会话及其队列。" : undefined);
  }

  async function confirm() {
    const operation = waiting.current;
    if (!operation || confirming.current || delivery === "unknown" || delivery === "unavailable") return;
    confirming.current = true;
    setBusy(true);
    setSendError("");
    try {
      if (operation.type === "send") {
        const { status } = await send({
          agentId, card, requestId: operation.requestId, message: operation.message, attempt: operation.attempt,
        });
        if (status !== "sent") {
          if (status === "not_accepted" || status === "queue_unavailable") operation.attempt++;
          setDelivery(status);
          return;
        }
      } else {
        await openExternalUrl(operation.href);
      }
      close(true);
      if (operation.type === "send") onSent(operation.message);
    } catch {
      if (operation.type === "send") setDelivery("unknown");
      else setSendError("无法打开链接。");
    } finally {
      confirming.current = false;
      setBusy(false);
    }
  }

  const deliveryMessage = {
    sent: "",
    not_accepted: "宿主尚未发送此草稿。连接恢复后可以重试。",
    queue_unavailable: "宿主未接受消息，且暂时无法排队。可保留草稿重试，或复制后等原会话空闲再手动发送。",
    unknown: "送达状态未知。请核对原会话及其队列，避免重复发送。",
    unavailable: "会话或卡片版本已不可发送。草稿可复制。",
  }[delivery ?? "sent"];
  const canConfirm = delivery !== "unknown" && delivery !== "unavailable";

  async function copyDraft() {
    const operation = waiting.current;
    if (operation?.type !== "send") return;
    try {
      await copyText(operation.message.prompt);
      setSendError("已复制草稿。");
    } catch {
      setSendError("无法复制草稿。可选择并复制上方文字。");
    }
  }

  const palette = cardPalette(theme);
  return (
    <>
      <HtmlFrame ref={frame} html={document} csp={{ resourceDomains: [], connectDomains: [] }}
        onMessage={onMessage} onError={({ type }) => setFrameError(type === "navigation"
          ? "卡片不能跳转到其他网页。请重新加载卡片。"
          : "卡片内容或依赖加载失败。")} />
      {frameError && <View style={{ paddingHorizontal: 12 }}>
        <Text style={{ color: theme.colors.statusDanger }} accessibilityLiveRegion="polite">{frameError}</Text>
        <Button label="重新加载" action={retry} color={theme.colors.accent} />
      </View>}
      {dialog && <Modal open title={dialog.type === "send" ? "发送到当前对话？" : "打开外部链接"}
        onOpenChange={(open) => { if (!open) dismiss(); }}>
        <Modal.Content>
          {dialog.type === "send" && (
            <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
              <Icon name="MessageSquare" size={15} color={palette.secondary} />
              <Text selectable style={{ color: palette.secondary, fontSize: 13, flexShrink: 1 }}>{conversationTitle}</Text>
            </View>
          )}
          <View style={{ backgroundColor: palette.soft, borderRadius: 12, padding: 16, gap: 6 }}>
            {dialog.type === "send" && dialog.message.title && (
              <Text selectable style={{ color: palette.secondary, fontSize: 13 }}>{dialog.message.title}</Text>
            )}
            <Text selectable style={{ color: palette.text, fontSize: 15, lineHeight: 24 }}>
              {dialog.type === "send" ? dialog.message.prompt : dialog.href}
            </Text>
          </View>
          {deliveryMessage && <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.statusWarning }}>{deliveryMessage}</Text>}
          {sendError && <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.foregroundMuted }}>{sendError}</Text>}
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
            <Button label={delivery ? "关闭" : "取消"} action={dismiss} disabled={busy} color={palette.text} borderColor={palette.border} />
            {dialog.type === "send" && (delivery === "queue_unavailable" || delivery === "unavailable") &&
              <Button label="复制草稿" action={() => { void copyDraft(); }} disabled={busy} color={theme.colors.accent} />}
            {canConfirm && <Button
              label={dialog.type === "external" ? "确认打开" : busy ? "正在发送…" : delivery ? "重试发送" : "确认发送"}
              action={() => { void confirm(); }} disabled={busy} color={palette.onActive} backgroundColor={palette.active} />}
          </View>
        </Modal.Content>
      </Modal>}
    </>
  );
}
