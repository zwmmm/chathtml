import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { openExternalUrl, useRpc, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { HtmlFrame, Icon, Modal, copyText, type HtmlFrameHandle } from "@getpaseo/plugin/client/ui";
import type { RpcOutput } from "@getpaseo/plugin";
import { z } from "zod";
import { followUp, readCard, saveState, sendFollowUp, stateInput, type ConfirmedMessage, type DeliveryStatus, type Reference } from "../shared/cards";
import { buildDocument, frameTheme } from "./document";
import { useMessages } from "./messages";
import type { MessageKey } from "./copy";
import { Card } from "./ui/card";
import { appearance as cardTheme, UITheme } from "./ui/theme";
import { PreviewLoading } from "./preview-loading";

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
type CardProps = PluginTimelineItemProps<Reference | { pending: true }>;
type Snapshot = RpcOutput<typeof readCard>;

export function nonce() {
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
  const data = props.item.data;
  const key = "pending" in data ? null : data.key;
  // Bind a streaming placeholder to its first reference without restarting its animation.
  const [firstKey, setFirstKey] = useState(key);
  if (firstKey === null && key !== null) setFirstKey(key);
  const instance = key === firstKey ? "initial" : key;
  return <CardInstance key={JSON.stringify([props.host.id, props.agentId, instance])} {...props} />;
}

// Native plugin builds have no DOM. Only the Web host exposes the live UI stack.
type FontRoot = { style: { getPropertyValue(name: string): string } };
declare const window: {
  document?: { documentElement: FontRoot };
  WheelEvent?: new (type: "wheel", options: { bubbles: boolean; deltaY: number }) => Event;
  CSS?: { supports(property: string, value: string): boolean };
  MutationObserver?: new (update: () => void) => {
    observe(root: FontRoot, options: { attributes: boolean; attributeFilter: string[] }): void;
    disconnect(): void;
  };
};

export function readFont() {
  if (typeof window === "undefined" || !window.document) return "";
  const font = window.document.documentElement.style.getPropertyValue("--paseo-ui-font").trim();
  return window.CSS?.supports("font-family", font) === false ? "" : font;
}

export function subscribeFont(update: () => void) {
  if (typeof window === "undefined" || !window.document || !window.MutationObserver) return () => {};
  const observer = new window.MutationObserver(update);
  observer.observe(window.document.documentElement, { attributes: true, attributeFilter: ["style"] });
  return () => observer.disconnect();
}

function notifyScrollUp(view: View | null) {
  if (Platform.OS !== "web" || !window.WheelEvent || !(view instanceof EventTarget)) return;
  // The browser already scrolls the chat. Only signal that it should stop following new messages.
  view.dispatchEvent(new window.WheelEvent("wheel", { bubbles: true, deltaY: -1 }));
}

function cardPalette({ colors }: CardProps["theme"]) {
  return {
    surface: colors.surface0, soft: colors.surface1, border: colors.border, subtle: colors.surface2,
    text: colors.foreground, secondary: colors.foregroundMuted,
    active: colors.accent, onActive: colors.accentForeground,
  };
}

function CardInstance({ agentId, item: { data }, theme, layout }: CardProps) {
  const { t, locale } = useMessages();
  const card = "pending" in data ? null : data;
  const read = useRpc(readCard);
  const readRef = useRef(read);
  readRef.current = read;
  const { id, version, key } = card ?? {};
  const identity = useMemo(() => id && version && key ? { id, version, key } : null, [id, version, key]);
  const [attempt, setAttempt] = useState(0);
  const [receipt, setReceipt] = useState<ConfirmedMessage | null>(null);
  const [conversationTitle, setConversationTitle] = useState(agentId);
  const [loaded, setLoaded] = useState<{ snapshot: Snapshot; document: string } | null>(null);
  const [frameReady, setFrameReady] = useState(false);
  const [error, setError] = useState<MessageKey | "">("");
  const [showLoading, setShowLoading] = useState(!card);
  const firstRead = useRef(true);
  const container = useRef<View>(null);
  const saveTail = useRef<Promise<void>>(Promise.resolve());
  const font = useSyncExternalStore(subscribeFont, readFont, () => "");
  const appearance = frameTheme(theme, font, locale);
  const currentAppearance = useRef(appearance);
  currentAppearance.current = appearance;

  useEffect(() => {
    if (!identity || receipt) return;
    let active = true;
    setLoaded(null);
    setFrameReady(false);
    setError("");
    const timer = setTimeout(() => {
      active = false;
      setError("readTimeout");
    }, 30_000);
    void saveTail.current.then(() => {
      if (active) return readRef.current({ agentId, card: identity });
    }).then((snapshot) => {
      if (!active || !snapshot) return;
      setConversationTitle(snapshot.conversationTitle ?? agentId);
      if (firstRead.current) {
        firstRead.current = false;
        if (snapshot.receipt) {
          setReceipt(snapshot.receipt);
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
      if (active) setError("readFailed");
    }).finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [agentId, identity, attempt, receipt]);

  const loading = !receipt && !frameReady && !error;
  useEffect(() => {
    if (!loading) {
      setShowLoading(false);
      return;
    }
    const timer = setTimeout(() => setShowLoading(true), 180);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    if (receipt || !loaded || frameReady || error) return;
    const timer = setTimeout(() => setError("loadTimeout"), 30_000);
    return () => clearTimeout(timer);
  }, [receipt, loaded, frameReady, error]);

  const palette = cardPalette(theme);
  const look = cardTheme(theme, font, t);
  const inset = layout.compact ? 12 : 16;
  const canDisplay = typeof HtmlFrame !== "undefined";
  const retry = () => {
    setError("");
    setLoaded(null);
    setFrameReady(false);
    setAttempt((value) => value + 1);
  };
  return (
    <UITheme.Provider value={look}>
      <Card style={{ padding: inset, overflow: "hidden" }}>
        {receipt ? (
          <View style={{ flexDirection: layout.compact ? "column" : "row",
            alignItems: layout.compact ? "flex-start" : "center", gap: 8 }}>
            <View style={{ flexShrink: 1, flexGrow: 1 }}>
              <Text accessibilityLiveRegion="polite" style={look.small}>{t("sentTo")}{conversationTitle}</Text>
              <Text selectable style={look.body}>{receipt.prompt}</Text>
            </View>
            <Button label={loaded?.snapshot.current ? t("again") : t("view")} action={() => {
              setLoaded(null);
              setReceipt(null);
            }} color={palette.active} />
          </View>
        ) : !canDisplay ? (
          <Text style={look.small}>{t("unsupported")}</Text>
        ) : error ? (
          <View style={{ alignItems: "flex-start", gap: 6 }}>
            <Text accessibilityLiveRegion="polite" style={look.small}>{t(error)}</Text>
            <Button label={t("retry")} action={retry} color={palette.active} />
          </View>
        ) : (
          <>
            {loading && showLoading && <PreviewLoading {...palette} fontSize={look.small.fontSize} />}
            {card && loaded && (
              <View ref={container} style={frameReady ? undefined : { position: "absolute", left: inset, right: inset,
                  opacity: 0, pointerEvents: "none", ...Platform.select({ web: { visibility: "hidden" } }) }}
                accessibilityElementsHidden={!frameReady} importantForAccessibility={frameReady ? "auto" : "no-hide-descendants"}>
                <LiveFrame key={attempt} agentId={agentId} card={card} theme={theme} appearance={appearance}
                  document={loaded.document} current={loaded.snapshot.current} conversationTitle={conversationTitle}
                  onScrollUp={() => notifyScrollUp(container.current)} onLoad={() => setFrameReady(true)} onError={setError}
                  queueSave={(work) => { saveTail.current = saveTail.current.then(work); }} onSent={setReceipt} />
              </View>
            )}
          </>
        )}
      </Card>
    </UITheme.Provider>
  );
}

function LiveFrame({ agentId, card, theme, appearance, document, current, conversationTitle, onScrollUp, onLoad, onError, queueSave, onSent }: {
  appearance: ReturnType<typeof frameTheme>;
  agentId: string; card: Reference; theme: CardProps["theme"]; document: string; current: boolean;
  conversationTitle: string; onLoad: () => void; onError: (error: MessageKey) => void;
  onScrollUp: () => void;
  queueSave: (work: () => Promise<void>) => void;
  onSent: (message: ConfirmedMessage) => void;
}) {
  const { t } = useMessages();
  const save = useRpc(saveState);
  const frame = useRef<HtmlFrameHandle>(null);
  const ready = useRef(false);
  const highestId = useRef(0);
  const { modal, ask, waiting } = useConfirmation(agentId, card, theme, conversationTitle, onSent, reply);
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
    const envelope = value as { channel?: unknown; type?: unknown } | null;
    if (envelope?.channel !== "chathtml") return;
    if (envelope.type === "scroll-up" && ready.current) return onScrollUp();
    if (envelope.type === "ready") {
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
      if (!current || !state.success) return reply(id, false, t("badState"));
      queueSave(async () => {
        try {
          await save({ agentId, card, state: state.data });
          reply(id, true);
        } catch {
          reply(id, false, t("saveFailed"));
        }
      });
      return;
    }
    if (waiting.current) return reply(id, false);
    const message = type === "send" ? followUp.safeParse(payload) : null;
    const link = type === "external" ? externalLink.safeParse(payload) : null;
    if (link?.success) {
      ask({ type: "external", id, href: link.data.href });
    } else if (current && message?.success) {
      ask({ type: "send", id, message: message.data, requestId: nonce(), attempt: 1 });
    } else {
      return reply(id, false, t("badRequest"));
    }
  }

  return (
    <>
      <HtmlFrame ref={frame} html={document} autoHeight={{ min: 1 }} csp={{ resourceDomains: [], connectDomains: [] }}
        onMessage={onMessage} onLoad={onLoad} onError={({ type }) => onError(type === "navigation"
          ? "navigation"
          : "loadFailed")} />
      {modal}
    </>
  );
}

export function useConfirmation(agentId: string, card: Reference | undefined, theme: CardProps["theme"],
  conversationTitle: string, onSent: (message: ConfirmedMessage) => void,
  reply?: (id: number, result: boolean, error?: string) => void) {
  const { t } = useMessages();
  const send = useRpc(sendFollowUp);
  const waiting = useRef<Confirmation | null>(null);
  const confirming = useRef(false);
  const [dialog, setDialog] = useState<Confirmation | null>(null);
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<MessageKey | "">("");
  const [delivery, setDelivery] = useState<DeliveryStatus | null>(null);

  function ask(operation: Confirmation) {
    if (!card || waiting.current) return;
    waiting.current = operation;
    setSendError("");
    setDelivery(null);
    setDialog(waiting.current);
  }

  function close(result: boolean, error?: string) {
    const operation = waiting.current;
    waiting.current = null;
    setDialog(null);
    if (operation) reply?.(operation.id, result, error);
  }

  function dismiss() {
    if (confirming.current) return;
    close(false, delivery === "unknown" ? t("verifyDelivery") : undefined);
  }

  async function confirm() {
    const operation = waiting.current;
    if (!card || !operation || confirming.current || delivery === "unknown" || delivery === "unavailable") return;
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
      else setSendError("linkFailed");
    } finally {
      confirming.current = false;
      setBusy(false);
    }
  }

  const deliveryMessage = {
    sent: "",
    not_accepted: t("notAccepted"),
    queue_unavailable: t("queueUnavailable"),
    unknown: t("unknownDelivery"),
    unavailable: t("unavailable"),
  }[delivery ?? "sent"];
  const canConfirm = delivery !== "unknown" && delivery !== "unavailable";

  async function copyDraft() {
    const operation = waiting.current;
    if (operation?.type !== "send") return;
    try {
      await copyText(operation.message.prompt);
      setSendError("copied");
    } catch {
      setSendError("copyFailed");
    }
  }

  const palette = cardPalette(theme);
  const modal = (
    <>
      {dialog && <Modal open title={dialog.type === "send" ? t("sendTitle") : t("linkTitle")}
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
          {sendError && <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.foregroundMuted }}>{t(sendError)}</Text>}
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
            <Button label={delivery ? t("close") : t("cancel")} action={dismiss} disabled={busy} color={palette.text} borderColor={palette.border} />
            {dialog.type === "send" && (delivery === "queue_unavailable" || delivery === "unavailable") &&
              <Button label={t("copy")} action={() => { void copyDraft(); }} disabled={busy} color={theme.colors.accent} />}
            {canConfirm && <Button
              label={dialog.type === "external" ? t("open") : busy ? t("sending") : delivery ? t("retrySend") : t("confirm")}
              action={() => { void confirm(); }} disabled={busy} color={palette.onActive} backgroundColor={palette.active} />}
          </View>
        </Modal.Content>
      </Modal>}
    </>
  );
  return { modal, ask, waiting };
}
