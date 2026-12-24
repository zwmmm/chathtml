# ChatHTML

ChatHTML 是一个 Paseo 插件。Agent 可以在回复里逐步生成 React Native 交互组件，后面的图表还在生成时，你就能操作前面的控件。你可以拖动滑块、切换方案、查看计算结果，再把选好的参数带回原会话继续讨论。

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

- **原生交互**　Agent 按需调用 `chathtml_read_skill()` 加载 [ChatHTML Skill](skills/chathtml/SKILL.md)，在 Markdown 的 `chathtml` 代码块里直接写 JSX。手机和桌面共用一套渲染器。同一条回复内的组件共享输入值。输入框、按钮和选择器都可直接交互。插件支持中英文，界面语言、主题和字号跟随 Paseo，Web 端还会同步自定义界面字体。
- **状态和发送**　原生控件的修改按会话和回复保存为私有状态。点击发送按钮后，先核对内容，再确认发送。重置会清除本条回复的输入。
- **复杂内容**　需要自定义 Canvas、3D 场景、浏览器原型或明确要求 HTML 时，使用 `chathtml_register` 注册完整片段。已注册的卡片仍按版本读取。

查看[原生组件格式与 HTML 接口](OVERVIEW.md)。复杂 HTML 可参考 [Visualize 指南](skills/visualize/SKILL.md)。
