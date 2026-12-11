import { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";

export function useAnswerFeedback() {
  const shift = useSharedValue(0);
  const scale = useSharedValue(1);
  const tone = useSharedValue(0);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: shift.value }, { scale: scale.value }],
    borderColor: tone.value > 0 ? "#7dcea0" : tone.value < 0 ? "#e74c3c" : "#f3e6c5",
  }));

  function showSuccess() {
    tone.value = withSequence(withTiming(1, { duration: 80 }), withTiming(0, { duration: 700 }));
    scale.value = withSequence(withTiming(1.06, { duration: 160 }), withTiming(1, { duration: 280 }));
    shift.value = 0;
  }

  function showFailure() {
    tone.value = withSequence(withTiming(-1, { duration: 60 }), withTiming(0, { duration: 420 }));
    scale.value = 1;
    shift.value = withSequence(
      withTiming(-14, { duration: 45 }),
      withTiming(14, { duration: 45 }),
      withTiming(-10, { duration: 40 }),
      withTiming(10, { duration: 40 }),
      withTiming(0, { duration: 40 })
    );
  }

  return { style, showSuccess, showFailure };
}
