import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { openExternalUrl, useRpc, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { HtmlFrame, Modal, copyText, type HtmlFrameHandle } from "@getpaseo/plugin/client/ui";
import type { RpcOutput } from "@getpaseo/plugin";
import { z } from "zod";
import { followUp, readCard, saveState, sendFollowUp, stateInput, type DeliveryStatus, type Reference } from "../shared/cards";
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

function Button({ label, action, color, disabled }: {
  label: string; action: () => void; color: string; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={action} disabled={disabled} style={{ padding: 10 }}>
      <Text style={{ color, opacity: disabled ? 0.5 : 1 }}>{label}</Text>
    </Pressable>
  );
}

export function ChatCard(props: CardProps) {
  return <CardInstance key={JSON.stringify([props.host.id, props.agentId, props.item.data.key])} {...props} />;
}

function CardInstance({ agentId, item: { data: card }, theme, layout }: CardProps) {
  const read = useRpc(readCard);
  const readRef = useRef(read);
  readRef.current = read;
  const { id, version, key } = card;
  const identity = useMemo(() => ({ id, version, key }), [id, version, key]);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(true);
  const [loaded, setLoaded] = useState<{ snapshot: Snapshot; document: string } | null>(null);
  const [error, setError] = useState("");
  const appearance = frameTheme(theme);
  const currentAppearance = useRef(appearance);
  currentAppearance.current = appearance;

  useEffect(() => {
    if (!expanded || !HtmlFrame) return;
    let active = true;
    setLoaded(null);
    setError("");
    void readRef.current({ agentId, card: identity }).then((snapshot) => {
      if (active) setLoaded({
        snapshot, document: buildDocument(
          snapshot.html, snapshot.state, snapshot.current, snapshot.stateModelContext, currentAppearance.current, snapshot.bindings,
        ),
      });
    }).catch(() => {
      if (active) setError("无法读取卡片。请检查连接或引用后重试。");
    });
    return () => { active = false; };
  }, [agentId, identity, attempt, expanded]);

  const retry = () => setAttempt((value) => value + 1);

  return (
    <View style={{
      width: "100%", maxWidth: card.mode === "wide" && !layout.compact ? 1024 : 720,
      alignSelf: "center", borderColor: theme.colors.border, borderWidth: 1, borderRadius: 10,
    }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 4 }}>
        <Text style={{ color: theme.colors.foreground, flex: 1 }}>{card.title ?? card.id}</Text>
        <Button label={expanded ? "收起" : "展开"} action={() => {
          setLoaded(null);
          setError("");
          setExpanded(!expanded);
        }} color={theme.colors.accent} />
      </View>
      {expanded && (!HtmlFrame
        ? <Text style={{ padding: 12, color: theme.colors.foregroundMuted }}>此客户端无法显示 HTML 卡片。</Text>
        : loaded
          ? <LiveFrame key={attempt} agentId={agentId} card={card} theme={theme}
              document={loaded.document} current={loaded.snapshot.current} retry={retry} />
          : <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
              <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.foregroundMuted }}>
                {error || "正在加载卡片…"}
              </Text>
              {error && <Button label="重试" action={retry} color={theme.colors.accent} />}
            </View>)}
    </View>
  );
}

function LiveFrame({ agentId, card, theme, document, current, retry }: {
  agentId: string; card: Reference; theme: CardProps["theme"]; document: string; current: boolean; retry: () => void;
}) {
  const save = useRpc(saveState);
  const send = useRpc(sendFollowUp);
  const frame = useRef<HtmlFrameHandle>(null);
  const ready = useRef(false);
  const highestId = useRef(0);
  const waiting = useRef<Confirmation | null>(null);
  const confirming = useRef(false);
  const saves = useRef<Promise<unknown>>(Promise.resolve());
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
      saves.current = saves.current.then(async () => {
        try {
          await save({ agentId, card, state: state.data });
          reply(id, true);
        } catch {
          reply(id, false, "未保存。请检查连接、状态大小或卡片版本。");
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
      {dialog && <Modal open title={dialog.type === "send" ? "发送到原会话" : "打开外部链接"}
        onOpenChange={(open) => { if (!open) dismiss(); }}>
        <Modal.Content>
          {dialog.type === "send" && dialog.message.title && <Text selectable style={{ color: theme.colors.foreground }}>
            {dialog.message.title}
          </Text>}
          <Text selectable style={{ color: theme.colors.foreground }}>
            {dialog.type === "send" ? dialog.message.prompt : dialog.href}
          </Text>
          {deliveryMessage && <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.statusWarning }}>{deliveryMessage}</Text>}
          {sendError && <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.foregroundMuted }}>{sendError}</Text>}
          <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
            <Button label={delivery ? "关闭" : "取消"} action={dismiss} disabled={busy} color={theme.colors.foregroundMuted} />
            {dialog.type === "send" && (delivery === "queue_unavailable" || delivery === "unavailable") &&
              <Button label="复制草稿" action={() => { void copyDraft(); }} disabled={busy} color={theme.colors.accent} />}
            {canConfirm && <Button
              label={dialog.type === "external" ? "确认打开" : delivery ? "重试发送" : "确认发送"}
              action={() => { void confirm(); }} disabled={busy} color={theme.colors.accent} />}
          </View>
        </Modal.Content>
      </Modal>}
    </>
  );
}
