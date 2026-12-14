# ChatHTML

在 Paseo 会话中展开交互式 HTML 卡片。卡片可保存本地选择，确认后可向原会话发送后续请求。

客户端需要 Paseo 0.20.0 或更新版本。服务端需要 Paseo 0.21.3 或更新版本，以检查逐会话的工具和提示能力。

- `chathtml_register` 接收内联 HTML 或会话目录内的相对路径。无参数调用返回该目录。登记完成后，在 Agent 最终回复中独立成行输出原样引用。一份 HTML 对应一个不可变版本。
- 将样式、脚本和图片随片段内嵌。页面从 `window.ChatHTML.widgetState` 读取状态，可用 `setWidgetState` 保存，明确点击时可调用 `sendFollowUpMessage`。宿主会显示实际发送内容，等待用户确认。
- `chathtml_get_state` 可由原会话按卡片 ID 获取已保存的 `modelContent`。仅用于界面恢复的数据放在 `privateContent`。状态最多 16 KiB，勿保存密钥或图片附件。

完整 Visualize Skill 的随包功能需要明确的复制、适配和分发授权。
