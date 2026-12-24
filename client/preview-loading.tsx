import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Text, View } from "react-native";
import { useMessages } from "./messages";
import { Icon } from "@getpaseo/plugin/client/ui";

export function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (active) setReduceMotion(value); }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => { active = false; listener?.remove(); };
  }, []);
  return reduceMotion;
}

export function PreviewLoading({ surface, subtle, secondary, fontSize, reduceMotion }: {
  surface: string; subtle: string; secondary: string; fontSize: number; reduceMotion: boolean;
}) {
  const { t } = useMessages();
  const [position] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (reduceMotion || !width) return;
    const animation = Animated.loop(Animated.timing(position, {
      toValue: 1, duration: 1250, easing: Easing.linear, isInteraction: false,
      useNativeDriver: Platform.OS !== "web",
    }));
    animation.start();
    return () => animation.stop();
  }, [position, reduceMotion, width]);

  const translateX = position.interpolate({ inputRange: [0, 1], outputRange: [-120, width] });
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t("loading")}
      accessibilityLiveRegion="polite" style={{ gap: 12, paddingVertical: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
        <Icon name="Sparkles" size={16} color={secondary} />
        <Text style={{ color: secondary, fontSize, lineHeight: Math.round(fontSize * 1.55) }}>{t("loading")}</Text>
      </View>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ gap: 10, overflow: "hidden" }}>
        {(["62%", "96%", "42%"] as const).map((length) =>
          <View key={length} style={{ width: length, height: 10, borderRadius: 5, backgroundColor: subtle }} />)}
        {!reduceMotion && width > 0 && (
          <Animated.View style={{ position: "absolute", top: 0, bottom: 0, flexDirection: "row",
            transform: [{ translateX }] }}>
            {[0.12, 0.31, 0.56, 0.82, 0.56, 0.31, 0.12].map((opacity, index) =>
              <View key={index} style={{ width: 17, opacity, backgroundColor: surface }} />)}
          </Animated.View>
        )}
      </View>
    </View>
  );
}
