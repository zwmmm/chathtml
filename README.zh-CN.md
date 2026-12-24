# ChatHTML for Paseo

[English](README.md) · 简体中文

**边生成，边操作。** 在报告生成时把「近 4 周」切到「近 12 周」，下载量和发布次数会立即更新。接着出现的趋势图也会按你选的 12 周绘制。

[![Paseo 产品调研报告，可切换时间范围、下载量和发布次数](assets/promo/cover.zh-CN.png)](https://cdn.jsdelivr.net/gh/zwmmm/chathtml@9dfa57e418ef8e82da8c2c3028bf52f5a789f25c/assets/promo/demo.zh-CN.mp4)

[观看中文演示（12.7 秒）](https://cdn.jsdelivr.net/gh/zwmmm/chathtml@9dfa57e418ef8e82da8c2c3028bf52f5a789f25c/assets/promo/demo.zh-CN.mp4) · [Watch in English (13.5 s)](https://cdn.jsdelivr.net/gh/zwmmm/chathtml@9dfa57e418ef8e82da8c2c3028bf52f5a789f25c/assets/promo/demo.en.mp4)

## 安装

在运行 Paseo 服务端的机器上执行以下命令。需要 Paseo 服务端 0.21.3 及以上、客户端 0.20.0 及以上，以及 Git、Node.js 和 npm。

```sh
paseo plugin add git:zwmmm/chathtml
paseo plugin ls chathtml
```

看到 `running` 后，用支持工具调用的 Agent 新建会话。

## 试一试

> 用 ChatHTML 比较两个套餐。A 每人每月 12 元，B 每月固定 100 元加每人 7 元。先给一个 5 到 50 人的滑块，再展示两种月费、差额和柱状图。加一个「继续算年费」按钮，带上选中的人数。

拖到 **20 人**时，两种套餐都是每月 **240 元**。拖到 **30 人**时，B 每月便宜 **50 元**。拖动滑块会在本地更新结果。点击「继续算年费」后，先核对消息，确认后再发给 Agent。

## 工作方式

- Agent 按需加载 [ChatHTML Skill](skills/chathtml/SKILL.md)，在 Markdown 的 `chathtml` 代码块中写 JSX。插件收到可用的组件后，逐步用 React Native 渲染。
- 同一条回复里的多个指标和图表可以共享输入。内置控件支持中英文，配色和字号跟随 Paseo。
- 需要自定义绘图、3D 场景或明确要求 HTML 时，Agent 可按 [Visualize 指南](skills/visualize/SKILL.md) 注册自包含的 HTML 预览。

卡片状态保存在 Paseo 服务端，请勿填写密码或密钥。详见[数据与权限](OVERVIEW.zh-CN.md)和[组件与接口示例](docs/authoring.zh-CN.md)。
