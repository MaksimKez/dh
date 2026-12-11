import { Audio } from "expo-av";
import { useRef, useState } from "react";
import {
  Button,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAnswerCheck } from "./hooks/use-answer-check";
import { useAnswerFeedback } from "./hooks/use-answer-feedback";
import { useDevourAnimation } from "./hooks/use-devour-animation";
import { useOrientationLayout } from "./hooks/use-orientation-layout";
import { usePuzzleTimer } from "./hooks/use-puzzle-timer";
import { PUZZLES, PUZZLE_SECONDS } from "./puzzles";

async function playDevour() {
  const created = await Audio.Sound.createAsync(require("./assets/devour.wav"), { volume: 0.85 });
  created.sound.setOnPlaybackStatusUpdate((status) => {
    if (status.isLoaded && status.didJustFinish) {
      created.sound.unloadAsync();
    }
  });
  await created.sound.playAsync();
}

export default function SphinxScreen() {
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [note, setNote] = useState("Answer the riddle before the sphinx grows hungry.");
  const [devoured, setDevoured] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [holding, setHolding] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const advancing = useRef(false);
  const puzzle = PUZZLES[index];
  const layout = useOrientationLayout();
  const { check } = useAnswerCheck(puzzle.answers);
  const feedback = useAnswerFeedback();
  const devour = useDevourAnimation(devoured);
  const timerKey = `${puzzle.id}-${attempt}`;
  const { remaining, reset } = usePuzzleTimer(
    PUZZLE_SECONDS,
    timerKey,
    !devoured && !cleared && !holding,
    () => {
    setDevoured(true);
    setNote("The time is gone. The sphinx devours you.");
    playDevour().catch(() => undefined);
  });

  function submit() {
    if (devoured || cleared || holding || advancing.current) {
      return;
    }
    if (!check(answer)) {
      feedback.showFailure();
      setNote("The sphinx rejects that answer. The riddle stays.");
      return;
    }
    feedback.showSuccess();
    if (index >= PUZZLES.length - 1) {
      setCleared(true);
      setNote("The sphinx lets you pass.");
      return;
    }
    advancing.current = true;
    setHolding(true);
    setNote("The sphinx accepts the answer.");
    setTimeout(() => {
      setIndex((value) => value + 1);
      setAnswer("");
      setNote("Answer the riddle before the sphinx grows hungry.");
      setHolding(false);
      advancing.current = false;
    }, 700);
  }

  function faceAgain() {
    setDevoured(false);
    setAnswer("");
    setNote("Answer the riddle before the sphinx grows hungry.");
    setAttempt((value) => value + 1);
    reset();
  }

  const picture = (
    <Animated.View style={[styles.imageWrap, devour.imageStyle]}>
      <Image source={require("./assets/sphinx.png")} style={styles.image} resizeMode="contain" />
    </Animated.View>
  );

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.page, { flexDirection: layout.direction }]}
          keyboardShouldPersistTaps="handled"
        >
          {layout.imageSide === "top" ? picture : null}
          <View style={styles.copy}>
            <Text style={styles.title}>The sphinx</Text>
            <Text style={styles.meta}>
              Riddle {index + 1} of {PUZZLES.length}
              {cleared ? "" : `  ·  ${remaining}s`}
            </Text>
            <Text style={styles.prompt}>{puzzle.prompt}</Text>
            <Animated.View style={[styles.field, feedback.style]}>
              <TextInput
                style={styles.input}
                value={answer}
                onChangeText={setAnswer}
                editable={!devoured && !cleared}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Your answer"
                placeholderTextColor="#8d8474"
                onSubmitEditing={submit}
              />
            </Animated.View>
            <Text style={styles.note}>{note}</Text>
            {devoured || holding ? null : (
              <Button
                title={cleared ? "The way is open" : "Respond"}
                onPress={submit}
                disabled={cleared}
                color="#8d6a3a"
              />
            )}
          </View>
          {layout.imageSide === "right" ? picture : null}
        </ScrollView>
      </KeyboardAvoidingView>
      <Animated.View pointerEvents="none" style={[styles.veil, devour.veilStyle]} />
      {devoured ? (
        <View style={styles.devouredBox}>
          <Text style={styles.devoured}>Devoured</Text>
          <Button title="Face the sphinx again" onPress={faceAgain} color="#8d6a3a" />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#141821",
  },
  page: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 20,
  },
  copy: {
    flexGrow: 1,
    flexShrink: 1,
    maxWidth: 520,
    gap: 12,
    justifyContent: "center",
  },
  title: {
    color: "#f3e6c5",
    fontSize: 28,
    fontWeight: "700",
    textAlign: "center",
  },
  meta: {
    color: "#c9d4c5",
    textAlign: "center",
  },
  prompt: {
    color: "#f7f1e3",
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
  },
  field: {
    borderWidth: 2,
    borderRadius: 10,
    borderColor: "#f3e6c5",
  },
  input: {
    color: "#1b140c",
    backgroundColor: "#f3e6c5",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  note: {
    color: "#f0c36a",
    textAlign: "center",
    lineHeight: 20,
  },
  imageWrap: {
    width: 220,
    height: 220,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  veil: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "#6b1020",
  },
  devouredBox: {
    position: "absolute",
    left: 24,
    right: 24,
    top: "38%",
    gap: 16,
    zIndex: 2,
  },
  devoured: {
    textAlign: "center",
    color: "#f7f1e3",
    fontSize: 42,
    fontWeight: "700",
  },
});
