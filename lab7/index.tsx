import AsyncStorage from "@react-native-async-storage/async-storage";
import { Audio } from "expo-av";
import * as Network from "expo-network";
import { useEffect, useRef, useState } from "react";
import { AppState, Button, ImageSourcePropType, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";

import { Enemy } from "./enemy";

type Move = "thrust" | "sweep" | "block";
type Race = "orc" | "goblin" | "troll";
type Phase = "idle" | "player" | "monster";

type Opponent = {
  race: Race;
  strength: number;
  stamina: number;
};

type Fight = {
  race: Race;
  enemyStrength: number;
  playerStamina: number;
  enemyStamina: number;
  phase: Phase;
  round: number;
  result: "" | "Victory!" | "Defeat...";
  log: string;
  picture: Move;
};

type EncounterEvent = {
  type: "event";
  stat: "strength" | "stamina";
  delta: number;
};

const PLAYER_STRENGTH = 5;
const PLAYER_STAMINA = 20;
const FIGHT_KEY = "lab7-fight";
const CACHE_KEY = "lab7-opponents";
const HTTP_URL = "http://127.0.0.1:4000/return-monster";
const SOCKET_URL = "ws://127.0.0.1:4000";
const REQUEST_TIMEOUT = 4000;

const NAMES: Record<Race, string> = {
  orc: "Orc",
  goblin: "Goblin",
  troll: "Troll",
};

const PICTURES: Record<Move, ImageSourcePropType> = {
  thrust: require("./assets/push.jpg"),
  sweep: require("./assets/swing.jpg"),
  block: require("./assets/block.jpg"),
};

function rollDamage(strength: number) {
  const roll = Math.floor(Math.random() * 6) + 1;
  return Math.floor((roll - 0.5) * strength);
}

function beats(attack: Move, defense: Move) {
  return (
    (attack === "thrust" && defense === "sweep") ||
    (attack === "sweep" && defense === "block") ||
    (attack === "block" && defense === "thrust")
  );
}

function isRace(value: string): value is Race {
  return value === "orc" || value === "goblin" || value === "troll";
}

function isOpponent(value: unknown): value is Opponent {
  if (!value || typeof value !== "object") {
    return false;
  }
  const item = value as Opponent;
  return (
    typeof item.race === "string" &&
    isRace(item.race) &&
    Number.isFinite(item.strength) &&
    Number.isFinite(item.stamina) &&
    item.strength > 0 &&
    item.stamina > 0
  );
}

function makeFight(opponent: Opponent, log: string): Fight {
  return {
    race: opponent.race,
    enemyStrength: opponent.strength,
    playerStamina: PLAYER_STAMINA,
    enemyStamina: opponent.stamina,
    phase: "idle",
    round: 1,
    result: "",
    log,
    picture: "thrust",
  };
}

async function play(kind: "hit" | "block") {
  const created = await Audio.Sound.createAsync(
    kind === "hit" ? require("./assets/hit.wav") : require("./assets/block.wav"),
    { volume: 0.7 }
  );
  created.sound.setOnPlaybackStatusUpdate((status) => {
    if (status.isLoaded && status.didJustFinish) {
      created.sound.unloadAsync();
    }
  });
  await created.sound.playAsync();
}

async function readCache(): Promise<Opponent | null> {
  const raw = await AsyncStorage.getItem(CACHE_KEY);
  if (!raw) {
    return null;
  }
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) {
    return null;
  }
  const templates = parsed.filter(isOpponent);
  if (templates.length === 0) {
    return null;
  }
  return templates[Math.floor(Math.random() * templates.length)];
}

async function remember(opponent: Opponent) {
  const raw = await AsyncStorage.getItem(CACHE_KEY);
  const parsed = raw ? (JSON.parse(raw) as unknown) : [];
  const templates = Array.isArray(parsed) ? parsed.filter(isOpponent) : [];
  templates.push(opponent);
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(templates.slice(-5)));
}

async function isOnline() {
  try {
    const state = await Network.getNetworkStateAsync();
    return state.isConnected !== false;
  } catch {
    return true;
  }
}

async function fetchMonster() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const response = await fetch(HTTP_URL, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const body = (await response.json()) as unknown;
    if (!isOpponent(body)) {
      throw new Error("Invalid opponent");
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

export default function DuelScreen() {
  const [fight, setFight] = useState<Fight | null>(null);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("Loading the opponent...");
  const [link, setLink] = useState("The encounter server is not connected.");
  const fightRef = useRef<Fight | null>(fight);
  const pendingMove = useRef<Move | null>(null);
  const waiting = useRef(false);
  const socketRef = useRef<WebSocket | null>(null);
  const retryRef = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backgroundRef = useRef(false);

  useEffect(() => {
    fightRef.current = fight;
  }, [fight]);

  function replaceFight(next: Fight) {
    fightRef.current = next;
    setFight(next);
  }

  function closeSocket() {
    if (retryTimer.current) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
    const socket = socketRef.current;
    socketRef.current = null;
    if (!socket) {
      return;
    }
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    socket.close();
  }

  function applyEvent(event: EncounterEvent) {
    const current = fightRef.current;
    if (!current || current.result || event.type !== "event" || !Number.isFinite(event.delta)) {
      return;
    }
    if (event.stat === "strength") {
      const enemyStrength = Math.max(1, current.enemyStrength + event.delta);
      replaceFight({
        ...current,
        enemyStrength,
        log: `The ${NAMES[current.race]} gains ${event.delta} strength. Strength is now ${enemyStrength}.`,
      });
      return;
    }
    if (event.stat === "stamina") {
      const enemyStamina = Math.max(1, current.enemyStamina + event.delta);
      replaceFight({
        ...current,
        enemyStamina,
        log: `The ${NAMES[current.race]} gains ${event.delta} stamina. Stamina is now ${enemyStamina}.`,
      });
    }
  }

  function connectSocket() {
    const current = fightRef.current;
    if (
      backgroundRef.current ||
      !current ||
      current.result ||
      current.playerStamina <= 0 ||
      current.enemyStamina <= 0
    ) {
      return;
    }
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      return;
    }
    closeSocket();
    const socket = new WebSocket(SOCKET_URL);
    socketRef.current = socket;
    socket.onopen = () => {
      retryRef.current = 0;
      setLink("The encounter server is connected.");
    };
    socket.onmessage = (message) => {
      try {
        applyEvent(JSON.parse(String(message.data)) as EncounterEvent);
      } catch {
        setLink("The server sent an event that could not be read.");
      }
    };
    socket.onerror = () => {
      setLink("The encounter connection failed.");
    };
    socket.onclose = () => {
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      const active = fightRef.current;
      if (backgroundRef.current || !active || active.result) {
        return;
      }
      const delay = Math.min(16000, 1000 * 2 ** retryRef.current);
      retryRef.current += 1;
      setLink(`The connection dropped. Reconnecting in ${delay / 1000}s.`);
      retryTimer.current = setTimeout(connectSocket, delay);
    };
  }

  function finishFight(next: Fight) {
    replaceFight(next);
    closeSocket();
    setLink("The encounter has ended. The connection is closed.");
  }

  function resolveMonster(playerMove: Move) {
    const current = fightRef.current;
    if (!current || current.result || current.phase === "idle") {
      return;
    }
    const enemyMove: Move = (["thrust", "sweep", "block"] as Move[])[Math.floor(Math.random() * 3)];
    let next: Fight = {
      ...current,
      picture: enemyMove,
      phase: "idle",
    };
    if (playerMove === enemyMove) {
      next.log = `Round ${current.round}: both chose ${playerMove}. Choose again.`;
      next.phase = "player";
      replaceFight(next);
      return;
    }
    const playerWins = beats(playerMove, enemyMove);
    const strength = playerWins ? PLAYER_STRENGTH : current.enemyStrength;
    const damage = rollDamage(strength);
    const stamina = playerWins ? current.enemyStamina : current.playerStamina;
    play(playerMove === "block" || enemyMove === "block" ? "block" : "hit").catch(() => undefined);
    if (damage > stamina) {
      finishFight({
        ...next,
        playerStamina: playerWins ? current.playerStamina : 0,
        enemyStamina: playerWins ? 0 : current.enemyStamina,
        result: playerWins ? "Victory!" : "Defeat...",
        log: `${playerMove} beats ${enemyMove}. ${damage} hit points end the fight.`,
      });
      return;
    }
    replaceFight({
      ...next,
      playerStamina: playerWins ? current.playerStamina : current.playerStamina - damage,
      enemyStamina: playerWins ? current.enemyStamina - damage : current.enemyStamina,
      round: current.round + 1,
      log: `${playerMove} beats ${enemyMove} for ${damage} hit points.`,
    });
  }

  async function beginEncounter(forceNew: boolean) {
    if (!forceNew) {
      const saved = await AsyncStorage.getItem(FIGHT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Fight;
        if (
          parsed &&
          !parsed.result &&
          parsed.playerStamina > 0 &&
          parsed.enemyStamina > 0 &&
          isRace(parsed.race)
        ) {
          replaceFight(parsed);
          setNotice("The unfinished encounter was restored.");
          setReady(true);
          return;
        }
      }
    }

    const cached = await readCache().catch(() => null);
    const online = await isOnline();
    if (!online) {
      if (!cached) {
        setNotice("No network connection, and no saved opponent is available.");
        setReady(true);
        return;
      }
      replaceFight(
        makeFight(cached, "Start a round, then swipe up, swipe right, or hold.")
      );
      setNotice("No network connection. The opponent comes from the saved cache.");
      setReady(true);
      return;
    }

    try {
      const monster = await fetchMonster();
      await remember(monster);
      replaceFight(makeFight(monster, "Start a round, then swipe up, swipe right, or hold."));
      setNotice("");
    } catch (error) {
      const timedOut = error instanceof Error && error.name === "AbortError";
      const reason = timedOut
        ? "The server did not respond in time."
        : "The server returned an error or could not be reached.";
      if (!cached) {
        setNotice(`${reason} No saved opponent is available.`);
      } else {
        replaceFight(makeFight(cached, "Start a round, then swipe up, swipe right, or hold."));
        setNotice(`${reason} The opponent comes from the saved cache.`);
      }
    } finally {
      setReady(true);
    }
  }

  useEffect(() => {
    beginEncounter(false).catch(() => {
      setNotice("The opponent could not be prepared.");
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (ready && fight) {
      AsyncStorage.setItem(FIGHT_KEY, JSON.stringify(fight));
    }
  }, [fight, ready]);

  useEffect(() => {
    if (!ready || !fight || fight.result) {
      return;
    }
    connectSocket();
    return () => {
      closeSocket();
    };
  }, [ready, fight?.result]);

  useEffect(() => {
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        backgroundRef.current = false;
        if (waiting.current && pendingMove.current) {
          waiting.current = false;
          const move = pendingMove.current;
          pendingMove.current = null;
          resolveMonster(move);
        }
        const current = fightRef.current;
        if (current && !current.result) {
          setLink("The app is active again. Restoring the encounter connection.");
          connectSocket();
        }
        return;
      }
      backgroundRef.current = true;
      closeSocket();
      setLink("The connection is paused while the app is in the background.");
    });

    const network = Network.addNetworkStateListener((state) => {
      if (state.isConnected === false) {
        setNotice("The network connection was lost. The encounter is kept on this device.");
        setLink("The network is unavailable. Reconnection will continue when it returns.");
        return;
      }
      const current = fightRef.current;
      if (current && !current.result && !backgroundRef.current) {
        setNotice("");
        connectSocket();
      }
    });

    return () => {
      appState.remove();
      network.remove();
      closeSocket();
    };
  }, []);

  function choose(move: Move) {
    const current = fightRef.current;
    if (!current || current.phase !== "player" || current.result) {
      return;
    }
    if (AppState.currentState !== "active") {
      pendingMove.current = move;
      waiting.current = true;
      replaceFight({
        ...current,
        phase: "monster",
        picture: move,
        log: `You chose ${move}. The monster waits.`,
      });
      return;
    }
    resolveMonster(move);
  }

  const chooseMove = (move: Move) => {
    choose(move);
  };

  const gesture = Gesture.Exclusive(
    Gesture.LongPress()
      .minDuration(350)
      .onStart(() => {
        runOnJS(chooseMove)("block");
      }),
    Gesture.Pan().onEnd((event) => {
      if (event.translationY < -40 && Math.abs(event.translationY) > Math.abs(event.translationX)) {
        runOnJS(chooseMove)("thrust");
      } else if (event.translationX > 40) {
        runOnJS(chooseMove)("sweep");
      }
    })
  );

  const enemyName = fight ? NAMES[fight.race] : "Opponent";

  return (
    <GestureHandlerRootView style={styles.root}>
      <Text style={styles.title}>{fight ? `Round ${fight.round}` : "Encounter"}</Text>
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <Text style={styles.link}>{link}</Text>
      {fight ? (
        <Enemy
          name={enemyName}
          strength={fight.enemyStrength}
          stamina={fight.enemyStamina}
          image={PICTURES[fight.picture]}
        />
      ) : null}
      <Text style={styles.line}>Your strength {PLAYER_STRENGTH}</Text>
      <Text style={styles.line}>Your stamina {fight ? fight.playerStamina : PLAYER_STAMINA}</Text>
      <Text style={styles.log}>{fight?.log ?? "Waiting for an opponent."}</Text>
      {fight?.result ? <Text style={styles.result}>{fight.result}</Text> : null}
      <Button
        title="Start round"
        onPress={() => {
          const current = fightRef.current;
          if (!current || current.result || current.phase !== "idle") {
            return;
          }
          replaceFight({
            ...current,
            phase: "player",
            log: "Swipe up to thrust, swipe right to sweep, or hold to block.",
          });
        }}
      />
      <GestureDetector gesture={gesture}>
        <View style={styles.pad}>
          <Text style={styles.padText}>
            {fight?.phase === "monster" ? "The monster is striking..." : "Gesture pad"}
          </Text>
        </View>
      </GestureDetector>
      <Button
        title="New duel"
        onPress={() => {
          closeSocket();
          setReady(false);
          setNotice("Loading the opponent...");
          AsyncStorage.removeItem(FIGHT_KEY)
            .then(() => beginEncounter(true))
            .catch(() => setNotice("The next opponent could not be loaded."));
        }}
      />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#141821",
    padding: 20,
    gap: 12,
    justifyContent: "center",
  },
  title: {
    color: "#f3e6c5",
    fontSize: 28,
    fontWeight: "700",
    textAlign: "center",
  },
  notice: {
    color: "#f0c36a",
    fontSize: 15,
    textAlign: "center",
  },
  link: {
    color: "#c9d4c5",
    fontSize: 14,
    textAlign: "center",
  },
  line: {
    color: "#f7f1e3",
    fontSize: 16,
    textAlign: "center",
  },
  log: {
    color: "#f7f1e3",
    fontSize: 16,
    lineHeight: 22,
    textAlign: "center",
  },
  result: {
    color: "#f3e6c5",
    fontSize: 32,
    fontWeight: "700",
    textAlign: "center",
  },
  pad: {
    height: 120,
    borderWidth: 1,
    borderColor: "#f3e6c5",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  padText: {
    color: "#f3e6c5",
  },
});
