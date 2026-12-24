import { useState } from "react";
import { Pressable, Text, View, type GestureResponderEvent } from "react-native";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { plot } from "./plot";
import type { Row } from "./model";

import type { Look } from "../ui/theme";
import { Button } from "../ui/button";
export function Slider({
  look: l,
  row,
  value,
  change,
}: {
  look: Look;
  row: Extract<Row, { type: "slider" }>;
  value: number;
  change: (n: number) => void;
}) {
  const { min, max, step, label, unit } = row;
  const [width, setWidth] = useState(0);
  const percent = Math.min(100, Math.max(0, (100 * (value - min)) / (max - min)));
  const adjust = (next: number) => change(Math.max(min, Math.min(max, Number(next.toFixed(8)))));
  function move(event: GestureResponderEvent) {
    if (width <= 16) return;
    const ratio = (event.nativeEvent.locationX - 8) / (width - 16);
    adjust(min + Math.round((ratio * (max - min)) / step) * step);
  }
  return (
    <View style={{ gap: 5 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
        <Text style={l.body}>{label}</Text>
        <Text style={[l.ui, { fontWeight: "600", fontVariant: ["tabular-nums"] }]}>
          {value}
          {unit}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <Button
          variant="outline"
          size="icon"
          label="−"
          accessibilityLabel={l.t("decrease", { label })}
          disabled={value <= min}
          onPress={() => adjust(value - step)}
        />
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min, max, now: value }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => adjust(value + (e.nativeEvent.actionName === "increment" ? step : -step))}
          style={{ flex: 1, height: 44, justifyContent: "center", paddingHorizontal: 8 }}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onResponderGrant={move}
          onResponderMove={move}
        >
          <View pointerEvents="none" style={{ height: 5, backgroundColor: l.c.surface2, borderRadius: 5 }}>
            <View style={{ width: `${percent}%`, height: 5, backgroundColor: l.c.accent, borderRadius: 5 }} />
            <View
              style={{
                position: "absolute",
                left: `${percent}%`,
                top: -6,
                marginLeft: -8,
                width: 17,
                height: 17,
                borderRadius: 10,
                backgroundColor: l.c.accent,
                borderWidth: 2,
                borderColor: l.c.surface0,
              }}
            />
          </View>
        </View>
        <Button
          variant="outline"
          size="icon"
          label="+"
          accessibilityLabel={l.t("increase", { label })}
          disabled={value >= max}
          onPress={() => adjust(value + step)}
        />
      </View>
    </View>
  );
}

export function Chart({ look: l, row }: { look: Look; row: Extract<Row, { type: "chart" }> }) {
  const [width, setWidth] = useState(0);
  const [show, setShow] = useState(false);
  const [active, setActive] = useState(-1);
  let view;
  try {
    view = plot(row.kind, row.rows, l.palette, l.c.border, row.beginning, l.t);
  } catch (error) {
    return (
      <Text style={l.small}>
        {row.label} · {error instanceof Error ? error.message : l.t("dataInvalid")}
      </Text>
    );
  }
  const { labels, svg, ratio } = view;
  const size = Math.min(width, 480);
  const vertical = /horizontal|leaderboard|rankedList|funnel/.test(row.kind);
  const compactLabels =
    !vertical &&
    !["heatmap", "scatter", "sankey"].includes(row.kind) &&
    labels.length * 5 * l.small.fontSize <= size;
  const selected = labels[active] ?? labels[labels.length - 1];
  return (
    <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[l.body, { fontWeight: "600", flexShrink: 1 }]}>{row.label}</Text>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setShow(!show)}>
          <Text style={[l.small, { color: l.c.accent }]}>{show ? l.t("hideData") : l.t("showData")}</Text>
        </Pressable>
      </View>
      {row.series && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {row.series.map((name, i) => (
            <Text key={i} style={l.small}>
              <Text style={{ color: l.palette[i % l.palette.length] }}>● </Text>
              {name}
            </Text>
          ))}
        </View>
      )}
      {size > 0 && (
        <Pressable
          accessibilityRole="image"
          accessibilityLabel={row.label + " " + selected}
          style={{
            alignSelf: "center",
            width: size,
            height: size * ratio,
            overflow: "hidden",
            justifyContent: "center",
          }}
          onPress={(e) => {
            const { locationX, locationY } = e.nativeEvent;
            const fraction = vertical ? locationY / (size * ratio) : locationX / size;
            if (["pie", "scatter", "heatmap", "sankey"].includes(row.kind)) setShow(true);
            else setActive(Math.max(0, Math.min(labels.length - 1, Math.floor(fraction * labels.length))));
          }}
        >
          <View pointerEvents="none" style={{ height: size, width: size, flexShrink: 0 }}>
            <Icon icon={{ svg }} size={size} color={l.c.foreground} />
          </View>
        </Pressable>
      )}
      {compactLabels ? (
        <View style={{ flexDirection: "row", alignSelf: "center", width: size }}>
          {labels.map((label, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              style={{ flex: 1, alignItems: "center", paddingVertical: 4, gap: 3 }}
              onPress={() => setActive(i)}
            >
              <Text style={[l.small, { textAlign: "center" }]}>
                {row.kind === "pie" && <Text style={{ color: l.palette[i % l.palette.length] }}>● </Text>}
                {label.split(" · ")[0]}
              </Text>
              <Text
                style={[
                  l.ui,
                  { textAlign: "center", fontWeight: "600", color: i === active ? l.c.accent : l.c.foreground },
                ]}
              >
                {label.split(" · ").slice(1).join(" · ")}
                {row.unit}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={{ gap: 4 }}>
          {!vertical && (
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={[l.small, { flexShrink: 1 }]}>{labels[0].split(" · ")[0]}</Text>
              <Text style={[l.small, { flexShrink: 1 }]}>{labels.at(-1)?.split(" · ")[0]}</Text>
            </View>
          )}
          <Text style={[l.ui, { fontWeight: "600" }]}>
            {selected}
            {row.unit}
          </Text>
        </View>
      )}
      {show &&
        labels.map((label, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            onPress={() => setActive(i)}
            style={{ paddingVertical: 6, borderTopWidth: 1, borderColor: l.c.border }}
          >
            <Text style={l.ui}>
              <Text style={{ color: l.palette[row.kind === "pie" ? i % l.palette.length : 0] }}>● </Text>
              {label}
              {row.unit}
            </Text>
          </Pressable>
        ))}
    </View>
  );
}

export function Table({ look: l, row }: { look: Look; row: Extract<Row, { type: "table" }> }) {
  return (
    <ScrollView horizontal>
      <View>
        {[row.columns, ...row.rows].map((cells, i) => (
          <View
            key={i}
            style={{
              flexDirection: "row",
              borderBottomWidth: 1,
              borderColor: l.c.border,
              backgroundColor: i ? l.c.surface0 : l.c.surface1,
            }}
          >
            {cells.map((cell, j) => (
              <Text
                key={j}
                style={[
                  l.ui,
                  { width: Math.max(105, l.ui.fontSize * 8), padding: 9, fontWeight: i ? "400" : "600" },
                ]}
              >
                {String(cell)}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

type Widget = Extract<Row, { type: "calendar" | "timeline" | "flame" | "stacktrace" }>;
const dateKey = (d: Date) => d.toISOString().slice(0, 10);

export function Calendar({ look: l, row }: { look: Look; row: Widget }) {
  const initial = new Date(String(row.rows[0][0]));
  const [date, setDate] = useState(Number.isFinite(initial.getTime()) ? initial : new Date());
  const [view, setView] = useState(row.view ?? "month");
  const first = new Date(date);
  if (view === "month") first.setUTCDate(1);
  if (view !== "day") first.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7));
  function shift(dir: number) {
    const next = new Date(date);
    if (view === "month") next.setUTCMonth(date.getUTCMonth() + dir, 1);
    else next.setUTCDate(date.getUTCDate() + dir * (view === "day" ? 1 : 7));
    setDate(next);
  }
  const events = row.rows.filter((r) => r[0] === dateKey(date));
  return (
    <View style={{ gap: 8 }}>
      <Text style={[l.body, { fontWeight: "600" }]}>
        {row.label} · {dateKey(date)}
      </Text>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        <Button
          size="sm"
          variant="outline"
          label="‹"
          accessibilityLabel={l.t("previous")}
          onPress={() => shift(-1)}
        />
        {(["day", "week", "month"] as const).map((name) => (
          <Button
            key={name}
            size="sm"
            variant={view === name ? "primary" : "outline"}
            label={l.t(name)}
            selected={view === name}
            onPress={() => setView(name)}
          />
        ))}
        <Button size="sm" variant="outline" label="›" accessibilityLabel={l.t("next")} onPress={() => shift(1)} />
      </View>
      {view !== "day" && (
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {l
            .t("weekdays")
            .split(" ")
            .map((d) => (
              <Text key={d} style={[l.small, { width: "14.28%", textAlign: "center" }]}>
                {d}
              </Text>
            ))}
          {Array.from({ length: view === "week" ? 7 : 42 }, (_, i) => {
            const day = new Date(first);
            day.setUTCDate(first.getUTCDate() + i);
            const key = dateKey(day),
              active = key === dateKey(date),
              has = row.rows.some((r) => r[0] === key);
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={key + (has ? " " + l.t("hasEvents") : "")}
                onPress={() => setDate(day)}
                style={{
                  width: "14.28%",
                  minHeight: 40,
                  borderRadius: 8,
                  justifyContent: "center",
                  alignItems: "center",
                  backgroundColor: active ? l.c.accent : l.c.surface0,
                }}
              >
                <Text
                  style={[
                    l.ui,
                    {
                      color: active
                        ? l.c.accentForeground
                        : day.getUTCMonth() === date.getUTCMonth()
                        ? l.c.foreground
                        : l.c.foregroundMuted,
                    },
                  ]}
                >
                  {day.getUTCDate()}
                </Text>
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: !has ? "transparent" : active ? l.c.accentForeground : l.c.accent,
                  }}
                />
              </Pressable>
            );
          })}
        </View>
      )}
      {events.length === 0 && <Text style={l.small}>{l.t("noEvents")}</Text>}
      {events.map((r, i) => (
        <Text key={i} style={l.body}>
          {r.slice(1).join(" · ")}
        </Text>
      ))}
    </View>
  );
}

export function Trace({ look: l, row }: { look: Look; row: Widget }) {
  const [active, setActive] = useState(0);
  if (row.type === "stacktrace")
    return (
      <View style={{ gap: 6 }}>
        <Text style={[l.body, { color: l.c.statusDanger }]}>{row.label}</Text>
        {row.rows.map((r, i) => (
          <Text selectable key={i} style={l.code}>
            {r.join(" · ")}
          </Text>
        ))}
      </View>
    );
  const end = Math.max(1, ...row.rows.map((r) => Number(r[1]) + Number(r[2])));
  if (!Number.isFinite(end) || row.rows.some((r) => !(Number(r[1]) >= 0 && Number(r[2]) >= 0)))
    return <Text style={l.small}>{l.t("badSpan")}</Text>;
  const flame = row.type === "flame";
  const levels = [...new Set(row.rows.map((r, i) => (flame ? Number(r[3] ?? 0) : i)))].sort((a, b) => a - b);
  return (
    <View style={{ gap: 5 }}>
      <Text style={l.body}>{row.label}</Text>
      {levels.map((level) => (
        <View key={level} style={{ height: 32, backgroundColor: l.c.surface1 }}>
          {row.rows.map(
            (r, i) =>
              (flame ? Number(r[3] ?? 0) : i) === level && (
                <Pressable
                  key={i}
                  onPress={() => setActive(i)}
                  accessibilityRole="button"
                  accessibilityLabel={r.join(" ")}
                  style={{
                    position: "absolute",
                    left: `${(100 * Number(r[1])) / end}%`,
                    width: `${(100 * Number(r[2])) / end}%`,
                    height: 32,
                    backgroundColor: l.palette[level % l.palette.length],
                    borderRadius: 4,
                    justifyContent: "center",
                    overflow: "hidden",
                  }}
                >
                  <Text numberOfLines={1} style={[l.small, { paddingHorizontal: 3, color: l.c.accentForeground }]}>
                    {String(r[0])}
                  </Text>
                </Pressable>
              )
          )}
        </View>
      ))}
      <Text style={l.small}>{row.rows[active]?.join(" · ")}</Text>
    </View>
  );
}
