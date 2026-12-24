# ChatHTML

在 Paseo 会话中边生成边操作原生卡片。普通问答、静态表格和关系图沿用 Markdown 或 Mermaid。正式交付、分享和评审使用 Artideck。

客户端需要 Paseo 0.20.0 或更新版本。服务端需要 Paseo 0.21.3 或更新版本，以检查逐会话的工具和提示能力。

## 原生卡片

Agent 在 Markdown 顶层写 `chathtml` 围栏，内容是带显式 `return` 的 JSX 函数体。每个区块可以跨行，先写最有用的控件。围栏还没结束时，客户端已经能显示完整的子组件。

```chathtml
const [n, setN] = useValue("seats", 20)
return <Stack>
  <Slider label="团队人数" min={5} max={50} value={n} unit=" 人" onChange={setN}/>
  <Row gap={8}>
    <Button disabled={n > 45} onClick={() => setN(n + 5)}>增加 5 人</Button>
    <Reset>重置</Reset>
  </Row>
</Stack>
```

同一条回复可以穿插普通 Markdown，再用相同的键读取当前人数。

```chathtml
const [n] = useValue("seats", 20)
const a = n * 12
const b = 100 + n * 7
return <Stack>
  <Grid min={118}>
    <Metric label="方案 A" value={a} unit="元"/>
    <Metric label="方案 B" value={b} unit="元"/>
  </Grid>
  <Chart label="月费对比" kind="bar" rows={[["方案 A", a], ["方案 B", b]]} unit="元"/>
  <Send prompt={"按 " + n + " 人继续算年费"}>继续算年费</Send>
</Stack>
```

交互会话打开时，`agent.open.before` 只在系统提示中说明何时用 `chathtml_read_skill()` 加载 [ChatHTML Skill](skills/chathtml/SKILL.md)。普通回答无需读取。需要交互且指南尚未在上下文中时，Agent 先读取组件签名、示例和限制，再直接输出 JSX，无需注册。只支持工具的宿主通过工具描述发现 Skill。

`useValue("seats", 20)` 在同一条回复中共享一个字段，键以英文字母开头，后续可含数字和下划线，最多 40 个字符。各区块使用相同初始值。`useState(20)` 仅在本区块内使用。状态值可为字符串、数字或布尔值。字段保存在原会话该回复的 `privateContent`，最多 16 KiB。只有用户确认发送的草稿进入后续消息。请勿填写密钥或密码。

插件对 JSX 语法树进行受限求值。支持 `const`、数组、算术和比较、条件表达式、模板字符串、`Math.min/max/round/ceil/floor/abs/sqrt/pow` 和 `toFixed`。控件的 `onChange` 直接接收 setter，按钮的 `onClick` 使用无参箭头函数调用一次 setter。每个区块最多 32,768 个字符、96 个组件，表格和图表最多 100 行。不支持导入、自定义函数、循环、任意对象访问或网络请求。

| 组件 | 写法 |
| --- | --- |
| Stack、Row、Grid | 可设置 gap。Row 支持 justify="between"，Grid 可指定 min 或 cols |
| Heading、Text、Caption、Code、Badge、Tooltip | 文字和表达式放在子节点里。图标用 Icon name，分隔线用 Divider |
| Slider | label、min、max、value、onChange，可选 step、unit |
| Input、Textarea、DatePicker、TimePicker | label、value、onChange，可选 placeholder。Input 支持 type="number"。日期和时间使用文本输入 |
| Switch、Checkbox | label、checked、onChange |
| Tabs、Radio、Select、Chips | options 为字符串数组，指定 value、onChange，可加 label |
| Button | 文字子节点、onClick，可选 disabled 和 variant（primary、secondary、ghost） |
| Send、Reset | 文字子节点，Send 另填 prompt。Reset 重置整条回复 |
| Metric、Progress | label、value、unit，进度条可设 max |
| Table、Carousel、Accordion | 表格填 columns、rows，另两种填 label 和字符串数组 items |
| Chart | label、kind、rows，可选 series 名称数组、unit、beginning。单系列可用 labels 和 data |
| Calendar | label、rows，每行填日期 YYYY-MM-DD、时间和事件，可选 view 为 day、week、month |
| Timeline、Flame、Stacktrace | label、rows。前两种填名称、起始、时长，火焰图另加深度。调用栈填函数名与位置 |

图表每行填标签和数值。折线、面积、堆叠面积、分组与堆叠柱形可填多列数值。支持 `line`、`area`、`stackedArea`、`bar`、`horizontalBar`、`stackedBar`、`horizontalStackedBar`、`stackedBar100`、`horizontalStackedBar100`、`sparkline`、`pie`、`waterfall`、`leaderboard`、`rankedList`、`funnel`。直方图 `histogram` 也可每行只填一个采样值。散点图 `scatter` 填 x、y，箱线图 `boxPlot` 填标签、最小值、下四分位数、中位数、上四分位数、最大值，热力图 `heatmap` 和桑基图 `sankey` 填两个维度和数值。

## 复杂 HTML 与历史卡片

超出组件表达范围的自定义绘制、3D 和浏览器原型，或明确要求 HTML 预览时使用。

- `chathtml_register` 接收内联 HTML 或会话目录内的相对路径。无参数调用返回该目录。登记完成后，在 Agent 最终回复中独立成行输出原样引用。一份 HTML 对应一个不可变版本。
- 将样式、脚本和图片随片段内嵌。页面从 `window.ChatHTML.widgetState` 读取状态，可用 `setWidgetState` 保存，明确点击时可调用 `sendFollowUpMessage`。宿主会显示实际发送内容，等待用户确认。
- `chathtml_get_state` 可由原会话按卡片 ID 获取已保存的 `modelContent`。仅用于界面恢复的数据放在 `privateContent`。状态最多 16 KiB，勿保存密钥或图片附件。

卡片只使用内嵌资源。点击 HTTP 或 HTTPS 链接后，宿主显示完整网址，经用户确认再在卡片外打开。

本机测试包内含 Visualize 1.0.97 的 43 个文件，位于 `skills/visualize/`，使用 ChatHTML 的页面接口和卡片引用。原包标注为 Proprietary，尚未确认对外分发授权。

同目录的 `manifest.json` 使用 `{version, files: [{path, bytes, sha256}]}`，路径相对于该目录，摘要覆盖适配后的文件。用 `npm run check:skill` 核对完整文件清单和摘要。两个 Skill 都按清单校验。`chathtml_read_skill({"skill":"visualize"})` 读取 HTML 指南，`chathtml_read_skill({"path":"charts/line.md"})` 读取对应的专题。只有读取工具不可用且明确标记 `chathtml/local-skill-readable=true` 的会话才会收到绝对路径提示。请仅在已确认会话的沙箱可读取安装目录时使用这个标签。

能确认消息尚未提交给宿主时，确认框保留草稿，可用同一请求重试。无法排队时可复制草稿，等原会话空闲后手动发送。送达状态未知时，确认框提示核对原会话及其队列。

基础样式和交互来自本机包内模板。需要时才加入锁定版本的 Lucide、Floating UI 或内置日历，详情页和导出均使用本地依赖。内嵌 JSON 数据可在卡片中一次读取。远程组件和实时数据源需要自包含回退。Web 宿主会拒绝 iframe 自导航后的页面展示，浏览器可能已经发起了该导航请求。
