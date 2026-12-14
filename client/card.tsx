import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Animated, Easing, Image, Platform, Pressable, Text, View } from "react-native";
import { openExternalUrl, useRpc, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { HtmlFrame, Icon, Modal, copyText, type HtmlFrameHandle } from "@getpaseo/plugin/client/ui";
import type { RpcOutput } from "@getpaseo/plugin";
import { z } from "zod";
import { followUp, readCard, saveState, sendFollowUp, stateInput, type ConfirmedMessage, type DeliveryStatus, type Reference } from "../shared/cards";
import { buildDocument, frameTheme } from "./document";
import { PreviewLoading, useReduceMotion } from "./preview-loading";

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

// Native plugin builds have no DOM. Only the Web host exposes the live UI stack.
type FontRoot = { style: { getPropertyValue(name: string): string } };
declare const window: {
  document?: { documentElement: FontRoot };
  CSS?: { supports(property: string, value: string): boolean };
  MutationObserver?: new (update: () => void) => {
    observe(root: FontRoot, options: { attributes: boolean; attributeFilter: string[] }): void;
    disconnect(): void;
  };
};

function readFont() {
  if (typeof window === "undefined" || !window.document) return "";
  const font = window.document.documentElement.style.getPropertyValue("--paseo-ui-font").trim();
  return window.CSS?.supports("font-family", font) === false ? "" : font;
}

function subscribeFont(update: () => void) {
  if (typeof window === "undefined" || !window.document || !window.MutationObserver) return () => {};
  const observer = new window.MutationObserver(update);
  observer.observe(window.document.documentElement, { attributes: true, attributeFilter: ["style"] });
  return () => observer.disconnect();
}

function cardPalette({ colors }: CardProps["theme"]) {
  return {
    surface: colors.surface0, soft: colors.surface1, border: colors.border, subtle: colors.surface2,
    text: colors.foreground, secondary: colors.foregroundMuted, success: colors.statusSuccess,
    active: colors.accent, onActive: colors.accentForeground,
  };
}

function useDisclosure(expanded: boolean) {
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));
  const [visible, setVisible] = useState(expanded);
  const [height] = useState(() => new Animated.Value(0));
  const [contentHeight, setHeight] = useState<number>();
  const initialLayout = useRef(true);

  useLayoutEffect(() => {
    const toValue = expanded ? 1 : 0;
    if (expanded) setVisible(true);
    if (reduceMotion) {
      progress.setValue(toValue);
      return;
    }
    const turn = Animated.timing(progress, {
      toValue, duration: 220, easing: Easing.inOut(Easing.quad),
      useNativeDriver: false, isInteraction: false,
    });
    turn.start();
    return () => turn.stop();
  }, [expanded, progress, reduceMotion]);

  // Keep the animated pixel height independent of the skeleton and iframe measurements.
  const target = expanded ? contentHeight : 0;
  useLayoutEffect(() => {
    if (target === undefined) return;
    function finish() {
      if (!expanded) setVisible(false);
    }
    if (reduceMotion || initialLayout.current) {
      initialLayout.current = false;
      height.setValue(target);
      finish();
      return;
    }
    const slide = Animated.timing(height, {
      toValue: target, duration: expanded ? 260 : 220,
      easing: Easing.bezier(0.32, 0, 0.2, 1),
      useNativeDriver: false, isInteraction: false,
    });
    slide.start(({ finished }) => { if (finished) finish(); });
    return () => slide.stop();
  }, [expanded, height, reduceMotion, target]);

  return {
    visible,
    reduceMotion,
    setHeight,
    bodyStyle: !visible
      ? { height: 0, ...Platform.select({ web: { visibility: "hidden" } }) }
      : initialLayout.current || reduceMotion ? undefined : { height },
    rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] }),
  };
}

function CardInstance({ agentId, item: { data: card }, theme, layout }: CardProps) {
  const read = useRpc(readCard);
  const readRef = useRef(read);
  readRef.current = read;
  const { id, version, key } = card;
  const identity = useMemo(() => ({ id, version, key }), [id, version, key]);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(true);
  const disclosure = useDisclosure(expanded);
  const [viewingReceipt, setViewingReceipt] = useState(false);
  const [receipt, setReceipt] = useState<ConfirmedMessage | null>(null);
  const [saved, setSaved] = useState(false);
  const [icon, setIcon] = useState<string>();
  const [conversationTitle, setConversationTitle] = useState(agentId);
  const [loaded, setLoaded] = useState<{ snapshot: Snapshot; document: string } | null>(null);
  const [frameReady, setFrameReady] = useState(false);
  const [error, setError] = useState("");
  const [showLoading, setShowLoading] = useState(false);
  const firstRead = useRef(true);
  const saveTail = useRef<Promise<void>>(Promise.resolve());
  const saveSequence = useRef(0);
  const font = useSyncExternalStore(subscribeFont, readFont, () => "");
  const appearance = frameTheme(theme, font);
  const currentAppearance = useRef(appearance);
  currentAppearance.current = appearance;

  useEffect(() => {
    if (viewingReceipt) return;
    let active = true;
    setLoaded(null);
    setFrameReady(false);
    setError("");
    const timer = setTimeout(() => {
      active = false;
      setError("读取卡片超时。请重试。");
    }, 30_000);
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
      setLoaded({
        snapshot, document: buildDocument(
          snapshot.html, snapshot.state, snapshot.current, snapshot.stateModelContext, currentAppearance.current, snapshot.bindings,
        ),
      });
    }).catch(() => {
      if (active) setError("无法读取卡片。请检查连接或引用后重试。");
    }).finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [agentId, identity, attempt, viewingReceipt]);

  const loading = expanded && !viewingReceipt && !frameReady && !error;
  useEffect(() => {
    if (!loading) {
      setShowLoading(false);
      return;
    }
    const timer = setTimeout(() => setShowLoading(true), 180);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    if (viewingReceipt || !loaded || frameReady || error) return;
    const timer = setTimeout(() => setError("卡片加载超时。请重试。"), 30_000);
    return () => clearTimeout(timer);
  }, [viewingReceipt, loaded, frameReady, error]);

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
  const base = theme.fontSize?.base ?? 14;
  const small = theme.fontSize?.sm ?? 12;
  const label = Math.round((small + base) / 2);
  const inset = compact ? 12 : 14;
  const canDisplay = typeof HtmlFrame !== "undefined";
  const retry = () => {
    setError("");
    setLoaded(null);
    setFrameReady(false);
    setAttempt((value) => value + 1);
  };
  const summaryText = summary ? (
    <Text numberOfLines={1} style={{ color: palette.secondary, fontSize: label, flexShrink: 1 }}>{summary}</Text>
  ) : null;

  return (
    <View style={{
      width: "100%", maxWidth: card.mode === "wide" && !compact ? 1024 : 720,
      alignSelf: "center", borderColor: palette.border, borderWidth: 1, borderRadius: 16,
      backgroundColor: palette.surface, overflow: "hidden",
    }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded}
        accessibilityLabel={[expanded ? "收起" : "展开", title, status, summary].filter(Boolean).join("，")}
        onPress={() => {
          if (viewingReceipt && loaded?.document) setLoaded({ snapshot: loaded.snapshot, document: "" });
          setExpanded((open) => !open);
        }}
        style={({ pressed }) => ({
          minHeight: compact ? 48 : 52, paddingHorizontal: inset, paddingVertical: 6,
          justifyContent: "center", outlineOffset: -3,
          borderRadius: 15, borderBottomLeftRadius: expanded ? 0 : 15, borderBottomRightRadius: expanded ? 0 : 15,
          borderBottomWidth: expanded ? 1 : 0, borderBottomColor: palette.subtle,
          backgroundColor: pressed ? palette.soft : palette.surface,
        })}>
        <View style={{ flexDirection: "row", gap: compact ? 8 : 10, alignItems: "center" }}>
          <View style={{ width: compact ? 20 : 22, height: compact ? 20 : 22 }}>
            {icon ? <Image accessible={false} source={{ uri: icon }} style={{ width: "100%", height: "100%" }} />
              : <Icon name="CodeXml" size={compact ? 20 : 22} color={palette.secondary} />}
          </View>
          <Text numberOfLines={1} style={{ color: palette.text, flex: 1, fontSize: compact ? label : base, fontWeight: "600" }}>{title}</Text>
          {!compact && summaryText && (
            <View style={{ flexShrink: 1, maxWidth: "40%", borderRightWidth: 1, borderRightColor: palette.border, paddingRight: 14 }}>
              {summaryText}
            </View>
          )}
          {!!status && <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Icon name={viewingReceipt ? "CircleCheck" : "CloudCheck"} size={15} color={viewingReceipt ? palette.success : palette.secondary} />
            <Text accessibilityLiveRegion="polite"
              style={{ color: viewingReceipt ? palette.success : palette.secondary, fontSize: compact ? small : label }}>{status}</Text>
          </View>}
          <Animated.View style={{ transform: [{ rotate: disclosure.rotate }] }}>
            <Icon name="ChevronDown" size={18} color={palette.secondary} />
          </Animated.View>
        </View>
        {compact && summaryText && <View style={{ marginLeft: 28, marginTop: 2 }}>{summaryText}</View>}
      </Pressable>
      {(disclosure.visible || !viewingReceipt) && (
        <Animated.View style={[{ overflow: "hidden", pointerEvents: expanded ? "auto" : "none" }, disclosure.bodyStyle]}
          aria-hidden={!expanded} importantForAccessibility={expanded ? "auto" : "no-hide-descendants"}>
          <View style={{ flexShrink: 0 }} onLayout={(event) => disclosure.setHeight(event.nativeEvent.layout.height)}>
            {viewingReceipt && receipt && !loaded?.document
              ? <View style={{
                  paddingHorizontal: inset, paddingVertical: 12, flexDirection: compact ? "column" : "row",
                  alignItems: compact ? "flex-start" : "center", gap: 8,
                }}>
                  <View style={{ flexShrink: 1, flexGrow: 1 }}>
                    <Text style={{ color: palette.secondary, fontSize: small, marginBottom: 4 }}>已发送到{conversationTitle}</Text>
                    <Text selectable style={{ color: palette.text, fontSize: base, lineHeight: Math.round(base * 1.55) }}>{receipt.prompt}</Text>
                  </View>
                  {error ? <Button label="重试" action={retry} color={palette.success} /> : null}
                  {loaded && <Button label={loaded.snapshot.current ? "重新调整" : "查看卡片"} action={() => {
                    setLoaded(null);
                    setViewingReceipt(false);
                  }} color={palette.success} />}
                </View>
              : <View style={{ paddingHorizontal: inset, paddingVertical: 12 }}>
                  {!canDisplay
                    ? <Text style={{ color: palette.secondary }}>此客户端无法显示 HTML 卡片。</Text>
                    : error
                      ? <View style={{ alignItems: "flex-start", gap: 6 }}>
                          <Text accessibilityLiveRegion="polite" style={{ color: palette.secondary }}>{error}</Text>
                          <Button label="重试" action={retry} color={palette.success} />
                        </View>
                      : loading && showLoading ? <PreviewLoading {...palette} fontSize={label} reduceMotion={disclosure.reduceMotion} /> : null}
                  {canDisplay && loaded && !error && (
                    <View style={frameReady ? undefined : { position: "absolute", left: inset, right: inset, opacity: 0, pointerEvents: "none",
                        ...Platform.select({ web: { visibility: "hidden" } }),
                      }}
                      accessibilityElementsHidden={!frameReady} importantForAccessibility={frameReady ? "auto" : "no-hide-descendants"}>
                      <LiveFrame key={attempt} expanded={expanded} agentId={agentId} card={card} theme={theme} appearance={appearance}
                        document={loaded.document} current={loaded.snapshot.current} conversationTitle={conversationTitle}
                        onLoad={() => setFrameReady(true)} onError={setError} queueSave={(work) => {
                          const sequence = ++saveSequence.current;
                          setSaved(false);
                          saveTail.current = saveTail.current.then(async () => {
                            if (await work() && saveSequence.current === sequence) setSaved(true);
                          });
                        }} onSent={onSent} />
                    </View>
                  )}
                </View>}
          </View>
        </Animated.View>
      )}
    </View>
  );
}

function LiveFrame({ expanded, agentId, card, theme, appearance, document, current, conversationTitle, onLoad, onError, queueSave, onSent }: {
  expanded: boolean; appearance: ReturnType<typeof frameTheme>;
  agentId: string; card: Reference; theme: CardProps["theme"]; document: string; current: boolean;
  conversationTitle: string; onLoad: () => void; onError: (error: string) => void;
  queueSave: (work: () => Promise<boolean>) => void;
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
  const [sendError, setSendError] = useState("");
  const [delivery, setDelivery] = useState<DeliveryStatus | null>(null);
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
    if (!expanded || waiting.current) return reply(id, false);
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
        onMessage={onMessage} onLoad={onLoad} onError={({ type }) => onError(type === "navigation"
          ? "卡片不能跳转到其他网页。请重新加载卡片。"
          : "卡片内容或依赖加载失败。")} />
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
