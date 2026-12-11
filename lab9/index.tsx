import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { runOnJS } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

const ORDER = ["sun", "moon", "star"] as const;
type SymbolId = (typeof ORDER)[number];
type Screen = "corridor" | "door";

const LABELS: Record<SymbolId, string> = {
  sun: "Sun",
  moon: "Moon",
  star: "Star",
};

const GLYPHS: Record<SymbolId, string> = {
  sun: "☀",
  moon: "☾",
  star: "★",
};

async function pulse(kind: "step" | "error" | "open") {
  try {
    if (kind === "step") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      return;
    }
    await Haptics.notificationAsync(
      kind === "open" ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error
    );
  } catch {
    return;
  }
}

export default function DoorScreen() {
  const [screen, setScreen] = useState<Screen>("corridor");
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("The chamber door is shut.");
  const stepRef = useRef(0);
  const openRef = useRef(false);
  const screenRef = useRef<Screen>("corridor");
  const busy = useRef(false);
  const shift = useSharedValue(0);
  const bolt = useSharedValue(0);

  screenRef.current = screen;
  openRef.current = open;

  const plateStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shift.value }],
  }));
  const boltStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bolt.value }],
  }));

  function remember(next: number) {
    stepRef.current = next;
    setStep(next);
  }

  function jolt() {
    shift.value = withSequence(
      withTiming(-14, { duration: 40 }),
      withTiming(14, { duration: 40 }),
      withTiming(-8, { duration: 40 }),
      withTiming(0, { duration: 40 })
    );
  }

  function resetAttempt(message: string) {
    remember(0);
    bolt.value = withTiming(0, { duration: 180 });
    jolt();
    setStatus("The mechanism has reset.");
    pulse("error");
    Alert.alert("The lock holds", message);
  }

  function begin(action: () => void) {
    if (busy.current || openRef.current || screenRef.current !== "door") {
      return;
    }
    busy.current = true;
    action();
    setTimeout(() => {
      busy.current = false;
    }, 280);
  }

  function pressSymbol(id: SymbolId) {
    begin(() => {
      const place = ORDER.indexOf(id);
      if (stepRef.current > 2 || place !== stepRef.current) {
        resetAttempt("The sequence failed and the mechanism has reset.");
        return;
      }
      const next = stepRef.current + 1;
      remember(next);
      setStatus(`${LABELS[id]} accepts the touch.`);
      pulse("step");
    });
  }

  function raiseBolt() {
    begin(() => {
      if (stepRef.current !== 3) {
        resetAttempt("The bolt will not move yet. The mechanism has reset.");
        return;
      }
      remember(4);
      bolt.value = withTiming(-36, { duration: 220 });
      setStatus("The bolt is raised. Hold the seal.");
      pulse("step");
    });
  }

  function tapSeal() {
    begin(() => {
      resetAttempt("A tap will not turn the seal. The mechanism has reset.");
    });
  }

  function turnSeal() {
    begin(() => {
      if (stepRef.current !== 4) {
        resetAttempt("The seal does not turn. The mechanism has reset.");
        return;
      }
      remember(5);
      openRef.current = true;
      setOpen(true);
      setStatus("The lock is open. The game can proceed to the next stage.");
      pulse("open");
      Alert.alert(
        "The lock is open",
        "The chamber door gives way. The game should proceed to the next stage."
      );
    });
  }

  function leave() {
    setScreen("corridor");
    if (!openRef.current) {
      remember(0);
      bolt.value = 0;
      setStatus("The chamber door is shut.");
    }
  }

  const sun = Gesture.Tap()
    .maxDuration(250)
    .onEnd(() => {
      runOnJS(pressSymbol)("sun");
    });
  const moon = Gesture.Tap()
    .maxDuration(250)
    .onEnd(() => {
      runOnJS(pressSymbol)("moon");
    });
  const star = Gesture.Tap()
    .maxDuration(250)
    .onEnd(() => {
      runOnJS(pressSymbol)("star");
    });
  const drawBolt = Gesture.Pan()
    .activeOffsetY(-24)
    .failOffsetX([-36, 36])
    .onEnd((event) => {
      if (event.translationY < -40) {
        runOnJS(raiseBolt)();
      }
    });
  const holdSeal = Gesture.Exclusive(
    Gesture.LongPress()
      .minDuration(450)
      .onStart(() => {
        runOnJS(turnSeal)();
      }),
    Gesture.Tap()
      .maxDuration(400)
      .onEnd(() => {
        runOnJS(tapSeal)();
      })
  );

  const gestures: Record<SymbolId, ReturnType<typeof Gesture.Tap>> = { sun, moon, star };

  if (screen === "corridor") {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.corridor}>
          <Text style={styles.title}>The corridor</Text>
          <Text style={styles.copy}>
            {open
              ? "The chamber ahead stands open."
              : "A closed chamber door waits at the end of the passage."}
          </Text>
          <Pressable style={styles.nav} onPress={() => setScreen("door")}>
            <Text style={styles.navText}>Approach the door</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Pressable style={styles.nav} onPress={leave}>
          <Text style={styles.navText}>Return to the corridor</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>The chamber door</Text>
      <Text style={styles.copy}>
        Sun, then moon, then star. Draw the bolt upward. Hold the seal.
      </Text>
      <Image source={require("./assets/door.png")} style={styles.door} resizeMode="contain" />
      <Animated.View style={[styles.plate, plateStyle]}>
        <View style={styles.symbols}>
          {ORDER.map((id, index) => (
            <GestureDetector key={id} gesture={gestures[id]}>
              <View
                style={[
                  styles.symbol,
                  step > index ? styles.symbolDone : null,
                  step === index && !open ? styles.symbolNext : null,
                ]}
              >
                <Text style={styles.glyph}>{GLYPHS[id]}</Text>
                <Text style={styles.symbolLabel}>{LABELS[id]}</Text>
              </View>
            </GestureDetector>
          ))}
        </View>
        <GestureDetector gesture={drawBolt}>
          <View style={styles.track}>
            <Animated.View style={[styles.bolt, boltStyle]} />
            <Text style={styles.trackLabel}>Bolt</Text>
          </View>
        </GestureDetector>
        <GestureDetector gesture={holdSeal}>
          <View style={[styles.seal, open ? styles.symbolDone : null]}>
            <Text style={styles.symbolLabel}>{open ? "Open" : "Hold the seal"}</Text>
          </View>
        </GestureDetector>
      </Animated.View>
      <Text style={styles.status}>{status}</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#141821",
    paddingHorizontal: 24,
    paddingBottom: 16,
  },
  corridor: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  header: {
    alignItems: "flex-start",
    marginBottom: 8,
  },
  title: {
    color: "#f3e6c5",
    fontSize: 26,
    fontWeight: "700",
    textAlign: "center",
  },
  copy: {
    color: "#f7f1e3",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 8,
  },
  door: {
    width: "100%",
    height: 180,
    marginVertical: 8,
  },
  plate: {
    alignSelf: "stretch",
    marginHorizontal: 8,
    borderWidth: 1,
    borderColor: "#f3e6c5",
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  symbols: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  symbol: {
    flex: 1,
    minHeight: 72,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#8d8474",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1d2430",
  },
  symbolNext: {
    borderColor: "#f0c36a",
  },
  symbolDone: {
    borderColor: "#7dcea0",
    backgroundColor: "#1c3328",
  },
  glyph: {
    color: "#f3e6c5",
    fontSize: 22,
  },
  symbolLabel: {
    color: "#f7f1e3",
    fontSize: 13,
  },
  track: {
    height: 84,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#8d8474",
    backgroundColor: "#1d2430",
    alignItems: "center",
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  bolt: {
    position: "absolute",
    top: 28,
    width: 86,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#f0c36a",
  },
  trackLabel: {
    color: "#c9d4c5",
    marginBottom: 8,
  },
  seal: {
    minHeight: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "#f0c36a",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#3a2a16",
  },
  status: {
    color: "#f0c36a",
    textAlign: "center",
    marginTop: 12,
    lineHeight: 20,
  },
  nav: {
    borderWidth: 1,
    borderColor: "#f3e6c5",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  navText: {
    color: "#f3e6c5",
  },
});
