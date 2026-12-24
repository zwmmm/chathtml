---
name: chathtml
description: Create interactive previews, calculators and controls inside a Paseo reply when the user wants to explore a result.
---

# ChatHTML

Use native cards for in-chat interaction. Ordinary answers, tables and static relationships can use Markdown or Mermaid. Respect explicit tool choices and project rules. Keep existing Artideck work, formal deliverables, sharing and reviews in Artideck. Show each result once.

Use the user's language for labels, placeholders, units and follow-up prompts, including Chinese and English. Keep component and prop names unchanged. The host supplies styling, fonts and theme.

## Stream JSX in Markdown

Write a top-level fenced block with language `chathtml`. Write a JSX function body with `const` declarations and one explicit `return`. Place the first usable control early so the reader can adjust it while you stream. Close each fence. Native cards need no registration.

```chathtml
const [n, setN] = useValue("seats", 4)
return <Stack>
  <Slider label="人数" min={1} max={20} value={n} onChange={setN}/>
  <Metric label="月费" value={n * 12} unit="元"/>
  <Button onClick={() => setN(4)}>恢复 4 人</Button>
</Stack>
```

Separate cards with ordinary Markdown. To share state within this reply, reuse the same `useValue` key and default in each block. For example, a later card can read the slider value.

```chathtml
const [n] = useValue("seats", 4)
return <Metric label="年费" value={n * 144} unit="元"/>
```

- Keys match `[A-Za-z][A-Za-z0-9_]{0,39}`. Use `const [n, setN] = useState(4)` for block-local state. Values are private strings, finite numbers or booleans. Never ask for secrets.
- Use arithmetic, comparisons, boolean logic, ternaries, template strings, arrays, `Math.min/max/round/ceil/floor/abs/sqrt/pow` and `number.toFixed(digits)`. Only use the calls and components listed here.
- Omit JSON, imports, loops, custom functions, objects, styles, HTML, network and host APIs. Limit each block to 96 elements, 32,768 characters and 100 data rows.

## Components

- Group elements in fragments, `Stack`, `Row gap={8} justify="between"` or `Grid min={118}` / `Grid cols={2}`. Wrap text in a text component.
- Heading, Text, Caption, Code, Badge and Tooltip take text children. Use Divider, Icon with name, Metric with label/value/unit and Progress with label/value/max.
- Bind Slider (min/max/step), Input (optional type="number"), Textarea, DatePicker, TimePicker and Tabs/Radio/Select/Chips (options={["A","B"]}) with label, value and onChange={setter}. Input and Textarea support placeholder. Checkbox and Switch use checked instead of value.
- Button takes text and a single update such as `onClick={() => setN(n + 1)}`, optional disabled and variant primary/secondary/ghost. `<Reset>Reset</Reset>` resets this reply's fields. `<Send prompt={"Quote for " + n}>Continue</Send>` requests confirmation before sending to chat.
- Chart takes label, kind and rows such as `rows={[["A",n],["B",2*n]]}`. Optional props include series (names), unit and beginning. Kinds include line, area, stackedArea, bar, horizontalBar, stackedBar, horizontalStackedBar, stackedBar100, horizontalStackedBar100, sparkline, pie, histogram, waterfall, leaderboard, rankedList, funnel, scatter [x,y], boxPlot [label,min,q1,median,q3,max], heatmap and sankey [from,to,value].
- Table takes columns and rows. Carousel and Accordion take label and items (strings). Calendar takes label and rows [YYYY-MM-DD,time,title]. Timeline and Flame take label and rows [label,start,duration,depth?]. Stacktrace takes label and rows [function,location].

## Complex HTML

Only for explicit HTML previews or visuals beyond the native components, read `chathtml_read_skill({"skill":"visualize"})` if the guide is not in context. With local file access, read [Visualize](../visualize/SKILL.md). Register the complete fragment with `chathtml_register` and emit its exact reference once. If registration is unavailable, use native cards or Markdown.
