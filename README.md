# ChatHTML for Paseo

English · [简体中文](README.zh-CN.md)

**Interact with a reply as it streams.** Switch a report from four weeks to twelve while the agent is still writing. The totals update immediately, and the chart uses your selection when it appears.

[![Paseo product review with a 12-week trend and controls for downloads and releases](assets/promo/cover.en.png)](https://cdn.jsdelivr.net/gh/zwmmm/chathtml@9dfa57e418ef8e82da8c2c3028bf52f5a789f25c/assets/promo/demo.en.mp4)

[Watch the English demo (13.5 s)](https://cdn.jsdelivr.net/gh/zwmmm/chathtml@9dfa57e418ef8e82da8c2c3028bf52f5a789f25c/assets/promo/demo.en.mp4) · [观看中文演示（12.7 秒）](https://cdn.jsdelivr.net/gh/zwmmm/chathtml@9dfa57e418ef8e82da8c2c3028bf52f5a789f25c/assets/promo/demo.zh-CN.mp4)

## Install

Run this on the machine hosting the Paseo daemon. You need Paseo daemon 0.21.3 or later, app 0.20.0 or later, Git, Node.js and npm.

```sh
paseo plugin add git:zwmmm/chathtml
paseo plugin ls chathtml
```

Once the status is `running`, start a new conversation with an agent that supports tools.

## Try it

> Use ChatHTML to compare two plans. A costs $12 per person per month. B costs $100 per month plus $7 per person. Start with a slider for 5 to 50 people, then show monthly totals, the difference and a bar chart. Add a button to ask for the annual cost at the selected team size.

At **20 people**, both plans cost **$240** per month. At **30**, B saves **$50** per month. Adjusting the slider updates the comparison locally. You can review the follow-up message before sending it.

## How it works

- The agent loads the [ChatHTML skill](skills/chathtml/SKILL.md) on demand and writes JSX in a `chathtml` Markdown block. The plugin renders supported components with React Native as they arrive.
- Inputs can drive several charts or calculations in one reply. The controls use Paseo’s theme and text sizes. Built-in labels support English and Simplified Chinese.
- For custom drawings, 3D scenes or explicit HTML requests, the agent can register a self-contained HTML preview using [Visualize](skills/visualize/SKILL.md).

Card state is stored on the daemon host. Do not enter secrets. See [data and permissions](OVERVIEW.md) and [component examples](docs/authoring.zh-CN.md) (Chinese).
