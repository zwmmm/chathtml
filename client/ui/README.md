# ChatHTML 的 React Native 组件

在 `client/native` 中按文件导入。聊天卡片通过 `UITheme.Provider` 提供 Paseo 的颜色、字体、字号和翻译。

```tsx
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Text } from "../ui/text";

function TeamName({ value, update }: { value: string; update: (name: string) => void }) {
  return (
    <>
      <Input accessibilityLabel="团队名称" value={value} onChangeText={update} />
      <Button variant="outline" onPress={() => update("")}><Text>清空</Text></Button>
    </>
  );
}
```

组件供插件代码使用。模型在 `chathtml` 围栏中可写的 JSX 由 [组件和表达式白名单](../native/jsx.ts) 限定，渲染映射见 [NativeReply](../native/reply.tsx)。

- UI 组件基于 [React Native Reusables](https://github.com/founded-labs/react-native-reusables/tree/7df9e76c65c6f866a0865aa2697635c162d3484f/packages/registry/src/nativewind/components/ui)，采用 React Native 样式对象和 Paseo 图标。见 [MIT 许可](LICENSE)。
- 交互逻辑采用 [RN Primitives 1.5.2](https://github.com/roninoss/rn-primitives/tree/1bebe66b12e7ddd3c313226e0bc2ee02b6e78ab4/packages) 的原生实现，浮层使用 React Native 的 Modal。见 [MIT 许可](primitives/LICENSE) 和 [Radix 许可](primitives/LICENSE.radix)。
