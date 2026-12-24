import { zh } from "../copy";
import type { charts } from "./model";

type Cell = number | string | boolean;
type Kind = (typeof charts)[number];

function histogram(rows: Cell[][]) {
  const data = rows.map((r) => Number(r.at(-1)));
  const lo = Math.min(...data),
    hi = Math.max(...data);
  const n = hi === lo ? 1 : Math.ceil(Math.sqrt(data.length));
  const step = (hi - lo) / n || 1;
  const bins = Array.from(
    { length: n },
    (_, i) =>
      [Number((lo + i * step).toFixed(3)) + "–" + Number((lo + (i + 1) * step).toFixed(3)), 0] as [string, number]
  );
  for (const x of data) bins[Math.min(n - 1, Math.floor((x - lo) / step))][1]++;
  return bins;
}

// Only coordinates and host palette values enter the SVG. Text stays in native controls.
export function plot(
  kind: Kind,
  input: Cell[][],
  palette: string[],
  border: string,
  beginning = 0,
  t: (key: keyof typeof zh) => string = (key) => zh[key]
) {
  const num = (v: Cell) => {
    const n = Number(v);
    if (!Number.isFinite(n) || Math.abs(n) > 1e15) throw Error(t("badValue"));
    return n;
  };
  const color = (i: number) => palette[i % palette.length];
  const round = (n: number) => Number(n.toFixed(2));
  let rows = input.slice();
  if (kind === "histogram" && rows[0].length === 1) {
    rows.forEach((row) => num(row[0]));
    rows = histogram(rows);
  }
  if (
    ["scatter", "pie", "leaderboard", "rankedList", "waterfall", "funnel", "histogram"].includes(kind) &&
    rows.some((row) => row.length !== 2)
  )
    throw Error(t("pair"));
  if (kind === "leaderboard" || kind === "rankedList") rows.sort((a, b) => num(b[1]) - num(a[1]));
  const H = kind === "sparkline" ? 64 : kind === "pie" ? 210 : 164;
  let marks = "";
  const path = (d: string, stroke: string, fill = "none", width = 2, opacity = 1) => {
    marks += `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="${fill}" opacity="${opacity}"/>`;
  };
  const rect = (x: number, y: number, w: number, h: number, c: string, opacity = 1) => {
    marks += `<rect x="${round(x)}" y="${round(y)}" width="${round(Math.max(0, w))}" height="${round(
      Math.max(0, h)
    )}" rx="1" fill="${c}" opacity="${opacity}"/>`;
  };
  const dot = (x: number, y: number, c: string) => {
    marks += `<circle cx="${round(x)}" cy="${round(y)}" r="3" fill="${c}"/>`;
  };
  let labels = rows.map((row) => row.join(" · "));
  if (kind === "sankey" || kind === "heatmap") {
    const left = [...new Set(rows.map((r) => r[0]))],
      right = [...new Set(rows.map((r) => r[1]))];
    const values = rows.map((r) => num(r[2]));
    if (kind === "heatmap") {
      const max = Math.max(1, ...values.map(Math.abs));
      rows.forEach(([a, b], i) => {
        const w = 320 / left.length,
          h = H / right.length;
        rect(
          left.indexOf(a) * w,
          right.indexOf(b) * h,
          w - 1,
          h - 1,
          color(values[i] < 0 ? 1 : 0),
          round(0.12 + (0.88 * Math.abs(values[i])) / max)
        );
      });
    } else {
      if (values.some((x) => x < 0)) throw Error(t("negativeFlow"));
      const total = values.reduce((a, b) => a + b, 0) || 1;
      const scale = (H * 0.75) / total;
      function nodes(names: Cell[], column: number) {
        let offset = 0;
        return names.map((name) => {
          const height = rows.reduce((sum, row, i) => sum + (row[column] === name ? values[i] * scale : 0), 0);
          const y = offset;
          rect(column ? 311 : 1, y, 8, height, color(column));
          offset += height + (H * 0.25) / names.length;
          return y;
        });
      }
      const from = nodes(left, 0),
        to = nodes(right, 1);
      rows.forEach(([a, b], i) => {
        const x = left.indexOf(a),
          y = right.indexOf(b),
          w = values[i] * scale;
        const start = round(from[x] + w / 2),
          end = round(to[y] + w / 2);
        path(`M9 ${start} C160 ${start} 160 ${end} 311 ${end}`, color(x), "none", round(w), 0.52);
        from[x] += w;
        to[y] += w;
      });
    }
  } else if (kind === "pie") {
    const values = rows.map((r) => num(r[1]));
    const sum = values.reduce((a, b) => a + b, 0);
    if (!sum || values.some((n) => n < 0)) throw Error(t("pie"));
    let angle = -Math.PI / 2;
    const point = () => round(160 + 80 * Math.cos(angle)) + " " + round(105 + 80 * Math.sin(angle));
    values.forEach((value, i) => {
      if (!value) return;
      const start = point();
      angle += (Math.PI * value) / sum;
      const middle = point();
      angle += (Math.PI * value) / sum;
      path(`M${start} A80 80 0 0 1 ${middle} A80 80 0 0 1 ${point()}`, color(i), "none", 42);
    });
  } else {
    const stacked = /stacked/i.test(kind),
      normalized = kind.endsWith("100");
    const horizontal = /horizontal|leaderboard|rankedList|funnel/.test(kind);
    const line = /line|area/i.test(kind);
    const values = rows.map((row) => row.slice(1).map(num));
    if (values.some((r) => !r.length || r.length !== values[0].length) || values.length * values[0].length > 400)
      throw Error(t("series"));
    if (kind === "waterfall") {
      let total = num(beginning);
      labels = [t("start") + " · " + total, ...rows.map((r) => r[0] + " · " + (num(r[1]) > 0 ? "+" : "") + r[1])];
      const changes = values.map(([v]) => [total, (total += v)]);
      values.splice(0, values.length, [0, beginning], ...changes, [0, total]);
      labels.push(t("total") + " · " + Number(total.toFixed(6)));
    }
    const ranges = values.map((row) => {
      const sum = row.reduce((a, b) => a + Math.abs(b), 0) || 1;
      let pos = 0,
        neg = 0;
      return row.map((n) => {
        const v = normalized ? n / sum : n;
        return !stacked ? [0, v] : v < 0 ? [neg, (neg += v)] : [pos, (pos += v)];
      });
    });
    const all = ranges.flat(2);
    const lo = Math.min(0, ...all),
      hi = Math.max(0, ...all);
    const scale = (n: number) => (n - lo) / (hi - lo || 1);
    const y = (n: number) => round(4 + (H - 8) * (1 - scale(n)));
    const count = values.length;
    const dx = 312 / count;
    const x = (i: number) => round(4 + (i + 0.5) * dx);
    if (horizontal) {
      const h = H / count;
      const X = (n: number) => round(4 + 312 * scale(n));
      ranges.forEach((group, i) =>
        group.forEach(([a, b], j) => {
          const size = (h * 0.76) / (stacked ? 1 : group.length);
          const width = Math.abs(X(a) - X(b));
          rect(
            kind === "funnel" ? (320 - width) / 2 : X(Math.min(a, b)),
            i * h + h * 0.12 + (stacked ? 0 : j * size),
            width,
            size,
            color(j)
          );
        })
      );
    } else {
      path(`M0 ${y(0)}H320`, border, "none", 1);
      if (line) {
        values[0].forEach((_, j) => {
          const top = ranges.map((r, i) => x(i) + " " + y(r[j][1]));
          if (/area/i.test(kind)) {
            const bottom = ranges.map((r, i) => x(i) + " " + y(r[j][0])).reverse();
            path("M" + [...top, ...bottom].join("L") + "Z", "none", color(j), 0, 0.32);
          }
          path("M" + top.join("L"), color(j));
          if (count <= 20 && kind !== "sparkline") ranges.forEach((r, i) => dot(x(i), y(r[j][1]), color(j)));
        });
      } else if (kind === "scatter") {
        const xs = rows.map((r) => num(r[0])),
          min = Math.min(...xs),
          max = Math.max(...xs);
        values.forEach(([v], i) =>
          dot(4 + 312 * (max === min ? 0.5 : (xs[i] - min) / (max - min)), y(v), color(0))
        );
      } else if (kind === "boxPlot") {
        values.forEach((r, i) => {
          if (r.length !== 5 || r.some((v, k) => k > 0 && v < r[k - 1])) throw Error(t("box"));
          const [min, q1, median, q3, max] = r.map(y);
          const w = Math.min(48, dx * 0.65);
          path(`M${x(i)} ${min}V${max}`, color(0));
          rect(x(i) - w / 2, q3, w, q1 - q3, color(0), 0.55);
          path(`M${x(i) - w / 2} ${median}h${w}`, color(0));
        });
      } else {
        ranges.forEach((group, i) => {
          const waterfall = kind === "waterfall";
          const bars = waterfall ? [values[i]] : group;
          const w = (dx * 0.75) / (stacked ? 1 : bars.length);
          bars.forEach(([a, b], j) =>
            rect(
              x(i) - dx * 0.375 + (stacked ? 0 : j * w),
              Math.min(y(a), y(b)),
              w,
              Math.abs(y(a) - y(b)),
              color(waterfall && b < a ? 3 : j)
            )
          );
        });
      }
    }
  }
  const svg = `<svg viewBox="0 0 320 320"><g transform="translate(0 ${(320 - H) / 2})">${marks}</g></svg>`;
  if (svg.length > 64000) throw Error(t("tooMuch"));
  return { svg, labels, ratio: H / 320 };
}
