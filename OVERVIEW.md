# ChatHTML

在 Paseo 会话中展开交互式 HTML 卡片。卡片可保存本地选择，确认后可向原会话发送后续请求。

客户端需要 Paseo 0.20.0 或更新版本。服务端需要 Paseo 0.21.3 或更新版本，以检查逐会话的工具和提示能力。

- `chathtml_register` 接收内联 HTML 或会话目录内的相对路径。无参数调用返回该目录。登记完成后，在 Agent 最终回复中独立成行输出原样引用。一份 HTML 对应一个不可变版本。
- 将样式、脚本和图片随片段内嵌。页面从 `window.ChatHTML.widgetState` 读取状态，可用 `setWidgetState` 保存，明确点击时可调用 `sendFollowUpMessage`。宿主会显示实际发送内容，等待用户确认。
- `chathtml_get_state` 可由原会话按卡片 ID 获取已保存的 `modelContent`。仅用于界面恢复的数据放在 `privateContent`。状态最多 16 KiB，勿保存密钥或图片附件。

卡片只使用内嵌资源。点击 HTTP 或 HTTPS 链接后，宿主显示完整网址，经用户确认再在卡片外打开。

会话内交互能明显改善理解，或用户明确要求在对话中预览时，可使用 ChatHTML。普通问答、表格和静态关系图沿用常规回答。现有 Artideck 作品、正式交付和评审遵循 Artideck 工作流。

本机测试包内含 Visualize 1.0.97 的 43 个文件，位于 `skills/visualize/`，使用 ChatHTML 的页面接口和卡片引用。原包标注为 Proprietary，尚未确认对外分发授权。

同目录的 `manifest.json` 使用 `{version, files: [{path, bytes, sha256}]}`，路径相对于该目录，摘要覆盖适配后的文件。用 `npm run check:skill` 核对完整文件清单和摘要。包完整且会话获准使用工具时，`chathtml_read_skill` 默认读取主文档，也可按相对路径读取列出的 Markdown 专题。只有明确标记 `chathtml/local-skill-readable=true` 的会话才会收到绝对路径提示。请仅在已确认会话的沙箱可读取安装目录时使用这个标签。

能确认消息尚未提交给宿主时，确认框保留草稿，可用同一请求重试。无法排队时可复制草稿，等原会话空闲后手动发送。送达状态未知时，确认框提示核对原会话及其队列。

基础样式和交互来自本机包内模板。需要时才加入锁定版本的 Lucide、Floating UI 或内置日历，详情页和导出均使用本地依赖。内嵌 JSON 数据可在卡片中一次读取。远程组件和实时数据源需要自包含回退。Web 宿主会拒绝 iframe 自导航后的页面展示，浏览器可能已经发起了该导航请求。
