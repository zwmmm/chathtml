# ChatHTML

ChatHTML 是一个 Paseo 插件，让 Agent 在聊天回复里直接展示可交互的 HTML 卡片。你可以拖动滑块、切换方案、查看计算结果，再把选好的参数带回原会话继续讨论。

## 试一个例子

安装后，在新的 Paseo 会话里发送下面的请求。

> 用 ChatHTML 做一张套餐对比卡片。A 每人每月 12 元，B 每月固定 100 元加每人 7 元。用滑块调整团队人数，从 5 人到 50 人，实时显示两种月费和差额。记住我的选择，加一个“继续算年费”按钮。

拖到 **20 人**时，两种套餐都是每月 240 元。拖到 **30 人**时，B 每月便宜 50 元。点击“继续算年费”，Paseo 会先展示准备发送的消息，确认后 Agent 才会收到你的选择并继续计算。

同样的交互也适合比较项目排期、调整模拟参数，或在对话里预览一个表单原型。

## 从源码安装

需要 Paseo 服务端 0.21.3 或更高版本、客户端 0.20.0 或更高版本，以及 Git、Node.js 和 npm。使用有权访问此私有仓库的账号，在运行 Paseo 服务端的机器上执行以下命令。

```sh
git clone https://github.com/zwmmm/chathtml.git
cd chathtml
npm ci --omit=dev
paseo plugin install "$PWD"
paseo plugin ls
```

看到 `chathtml` 的状态为 `running` 后，新建会话即可试用。Paseo 从这个目录加载插件，请保留该目录。

## 卡片如何工作

- **显示**　Agent 注册 HTML 片段后，Paseo 在对话中显示卡片。卡片使用宿主主题和字号，在 Web 端还能跟随自定义界面字体。
- **保存**　卡片可以在本地记住选择。原会话的 Agent 可查询卡片保存的 `modelContent`，仅用于恢复界面的 `privateContent` 不会随查询返回。
- **确认**　保存选择不会触发新一轮对话。向原会话发送后续请求或打开外部链接时，Paseo 会先请你确认。

开发卡片时可查阅 [插件接口与状态说明](OVERVIEW.md) 和 [Visualize 编写指南](skills/visualize/SKILL.md)。
