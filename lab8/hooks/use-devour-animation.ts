import { useEffect } from "react";
import { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

export function useDevourAnimation(active: boolean) {
  const scale = useSharedValue(1);
  const veil = useSharedValue(0);

  useEffect(() => {
    scale.value = withTiming(active ? 2.35 : 1, { duration: active ? 900 : 250 });
    veil.value = withTiming(active ? 0.88 : 0, { duration: active ? 900 : 250 });
  }, [active, scale, veil]);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const veilStyle = useAnimatedStyle(() => ({
    opacity: veil.value,
  }));

  return { imageStyle, veilStyle };
}
