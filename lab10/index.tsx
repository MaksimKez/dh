import * as FileSystem from "expo-file-system/legacy";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type ScreenId = "camp" | "corridor" | "chamber";

type Weapon = {
  id: string;
  name: string;
  damage: number;
  defense: number;
  rarity: string;
  price: number;
  description: string;
  imageLocalUri: string | null;
};

type GameProgress = {
  experience: number;
  level: number;
  heroName: string;
  screen: ScreenId;
  weapon: Weapon | null;
};

const SAVE_FILE = `${FileSystem.documentDirectory ?? ""}savegame.json`;
const WEAPON_IMAGE_FILE = `${FileSystem.documentDirectory ?? ""}weapon.png`;
const WEAPON_META_FILE = `${FileSystem.documentDirectory ?? ""}weapon.json`;

// Remote premium weapon hosted with this laboratory branch.
const REMOTE_WEAPON_STATS =
  "https://raw.githubusercontent.com/MaksimKez/dh/lab10/lab10/remote/weapon.json";
const REMOTE_WEAPON_IMAGE =
  "https://raw.githubusercontent.com/MaksimKez/dh/lab10/lab10/remote/weapon.png";

const DEFAULT_PROGRESS: GameProgress = {
  experience: 0,
  level: 1,
  heroName: "Ashen Wanderer",
  screen: "camp",
  weapon: null,
};

function isScreenId(value: unknown): value is ScreenId {
  return value === "camp" || value === "corridor" || value === "chamber";
}

function parseProgress(raw: string): GameProgress | null {
  try {
    const data = JSON.parse(raw) as Partial<GameProgress>;
    if (
      typeof data.experience !== "number" ||
      typeof data.level !== "number" ||
      typeof data.heroName !== "string" ||
      !isScreenId(data.screen)
    ) {
      return null;
    }

    let weapon: Weapon | null = null;
    if (data.weapon && typeof data.weapon === "object") {
      const item = data.weapon as Partial<Weapon>;
      if (
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.damage === "number" &&
        typeof item.defense === "number" &&
        typeof item.rarity === "string" &&
        typeof item.price === "number" &&
        typeof item.description === "string"
      ) {
        weapon = {
          id: item.id,
          name: item.name,
          damage: item.damage,
          defense: item.defense,
          rarity: item.rarity,
          price: item.price,
          description: item.description,
          imageLocalUri: typeof item.imageLocalUri === "string" ? item.imageLocalUri : null,
        };
      }
    }

    return {
      experience: data.experience,
      level: data.level,
      heroName: data.heroName,
      screen: data.screen,
      weapon,
    };
  } catch {
    return null;
  }
}

export default function SaveGame() {
  const [progress, setProgress] = useState<GameProgress>(DEFAULT_PROGRESS);
  const [status, setStatus] = useState("Ready. No save file has been loaded yet.");
  const [busy, setBusy] = useState(false);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    void boot();
  }, []);

  async function boot() {
    try {
      if (!FileSystem.documentDirectory) {
        setProgress(DEFAULT_PROGRESS);
        setStatus("Storage is unavailable on this platform. Starting with default progress.");
        return;
      }

      const info = await FileSystem.getInfoAsync(SAVE_FILE);
      if (!info.exists) {
        setProgress(DEFAULT_PROGRESS);
        setStatus("First launch: no save file found. Starting with default progress.");
        return;
      }

      const raw = await FileSystem.readAsStringAsync(SAVE_FILE);
      const loaded = parseProgress(raw);
      if (!loaded) {
        setProgress(DEFAULT_PROGRESS);
        setStatus("Save file was corrupted. Starting with default progress.");
        return;
      }

      const withLocalImage = await attachLocalWeaponImage(loaded);
      setProgress(withLocalImage);
      setStatus("Existing progress loaded on start.");
    } catch {
      setProgress(DEFAULT_PROGRESS);
      setStatus("Could not read the save file. Starting with default progress.");
    } finally {
      setBooting(false);
    }
  }

  async function attachLocalWeaponImage(next: GameProgress): Promise<GameProgress> {
    if (!next.weapon) {
      return next;
    }

    const localInfo = await FileSystem.getInfoAsync(WEAPON_IMAGE_FILE);
    if (localInfo.exists) {
      return {
        ...next,
        weapon: {
          ...next.weapon,
          imageLocalUri: WEAPON_IMAGE_FILE,
        },
      };
    }

    return {
      ...next,
      weapon: {
        ...next.weapon,
        imageLocalUri: null,
      },
    };
  }

  async function saveFile() {
    if (!FileSystem.documentDirectory) {
      setStatus("Save error: local storage is unavailable.");
      Alert.alert("Save error", "Local storage is unavailable on this platform.");
      return;
    }

    setBusy(true);
    try {
      const content = JSON.stringify(progress, null, 2);
      await FileSystem.writeAsStringAsync(SAVE_FILE, content);
      setStatus("Progress saved to savegame.json.");
      Alert.alert("Progress saved", "The hero statistics were written to the local file.");
    } catch (error) {
      console.error("File save error:", error);
      setStatus("Save error: the progress file could not be written.");
      Alert.alert("Save error", "The progress file could not be written.");
    } finally {
      setBusy(false);
    }
  }

  async function loadFile() {
    if (!FileSystem.documentDirectory) {
      setStatus("Load error: local storage is unavailable.");
      return;
    }

    setBusy(true);
    try {
      const info = await FileSystem.getInfoAsync(SAVE_FILE);
      if (!info.exists) {
        setProgress(DEFAULT_PROGRESS);
        setStatus("Load error: save file is missing. Default progress restored.");
        Alert.alert("Load error", "No save file was found.");
        return;
      }

      const raw = await FileSystem.readAsStringAsync(SAVE_FILE);
      const loaded = parseProgress(raw);
      if (!loaded) {
        setProgress(DEFAULT_PROGRESS);
        setStatus("Load error: save file is corrupted. Default progress restored.");
        Alert.alert("Load error", "The save file is corrupted.");
        return;
      }

      const withLocalImage = await attachLocalWeaponImage(loaded);
      setProgress(withLocalImage);
      setStatus("Progress loaded from savegame.json.");
      Alert.alert("Progress loaded", "The hero statistics were restored from the local file.");
    } catch (error) {
      console.error("File read error:", error);
      setProgress(DEFAULT_PROGRESS);
      setStatus("Load error: the save file is inaccessible. Default progress restored.");
      Alert.alert("Load error", "The save file is inaccessible.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadWeapon() {
    if (!FileSystem.documentDirectory) {
      setStatus("Download error: local storage is unavailable.");
      Alert.alert("Download error", "Local storage is unavailable on this platform.");
      return;
    }

    setBusy(true);
    try {
      const localImage = await FileSystem.getInfoAsync(WEAPON_IMAGE_FILE);
      const localMeta = await FileSystem.getInfoAsync(WEAPON_META_FILE);

      let statsRaw: string;
      let imageUri = WEAPON_IMAGE_FILE;

      if (localMeta.exists && localImage.exists) {
        statsRaw = await FileSystem.readAsStringAsync(WEAPON_META_FILE);
        setStatus("Weapon data already on device. Loading the local image and statistics.");
      } else {
        const imageResult = await FileSystem.downloadAsync(REMOTE_WEAPON_IMAGE, WEAPON_IMAGE_FILE);
        if (imageResult.status !== 200) {
          throw new Error(`Image download failed with status ${imageResult.status}`);
        }

        const statsResult = await FileSystem.downloadAsync(REMOTE_WEAPON_STATS, WEAPON_META_FILE);
        if (statsResult.status !== 200) {
          throw new Error(`Stats download failed with status ${statsResult.status}`);
        }

        statsRaw = await FileSystem.readAsStringAsync(WEAPON_META_FILE);
        imageUri = imageResult.uri;
        setStatus("Premium weapon downloaded from the remote server.");
      }

      const stats = JSON.parse(statsRaw) as Partial<Weapon> & { imageFileName?: string };
      if (
        typeof stats.id !== "string" ||
        typeof stats.name !== "string" ||
        typeof stats.damage !== "number" ||
        typeof stats.defense !== "number" ||
        typeof stats.rarity !== "string" ||
        typeof stats.price !== "number" ||
        typeof stats.description !== "string"
      ) {
        throw new Error("Weapon statistics file is invalid.");
      }

      const weapon: Weapon = {
        id: stats.id,
        name: stats.name,
        damage: stats.damage,
        defense: stats.defense,
        rarity: stats.rarity,
        price: stats.price,
        description: stats.description,
        imageLocalUri: imageUri,
      };

      const next: GameProgress = {
        ...progress,
        experience: progress.experience + 25,
        level: Math.max(progress.level, 2),
        screen: "chamber",
        weapon,
      };

      setProgress(next);
      await FileSystem.writeAsStringAsync(SAVE_FILE, JSON.stringify(next, null, 2));
      setStatus(
        localMeta.exists && localImage.exists
          ? "Local weapon loaded and written into the progress file."
          : "Remote weapon purchased, cached locally, and written into the progress file."
      );
      Alert.alert("Weapon ready", `${weapon.name} is now part of the hero loadout.`);
    } catch (error) {
      console.error("Download error:", error);
      setStatus("Download error: could not reach the server or read the weapon file.");
      Alert.alert(
        "Download error",
        "The premium weapon could not be downloaded. Check the network connection and try again."
      );
    } finally {
      setBusy(false);
    }
  }

  function gainExperience() {
    setProgress((current) => {
      const experience = current.experience + 15;
      const level = Math.floor(experience / 50) + 1;
      return {
        ...current,
        experience,
        level,
        screen: level >= 3 ? "chamber" : current.screen === "camp" ? "corridor" : current.screen,
      };
    });
    setStatus("Experience gained. Save the progress to keep it.");
  }

  if (booting) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.center}>
          <ActivityIndicator color="#f0c36a" />
          <Text style={styles.copy}>Checking for a local save file…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Save menu</Text>
        <Text style={styles.copy}>
          Store the hero progress as JSON, restore it later, or unlock a premium weapon from the
          remote server.
        </Text>

        <View style={styles.card}>
          <Text style={styles.section}>Hero statistics</Text>
          <Text style={styles.stat}>Name: {progress.heroName}</Text>
          <Text style={styles.stat}>Level: {progress.level}</Text>
          <Text style={styles.stat}>Experience: {progress.experience}</Text>
          <Text style={styles.stat}>Current screen: {progress.screen}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>Equipped weapon</Text>
          {progress.weapon ? (
            <>
              <Text style={styles.stat}>{progress.weapon.name}</Text>
              <Text style={styles.stat}>
                Damage {progress.weapon.damage} · Defense {progress.weapon.defense}
              </Text>
              <Text style={styles.stat}>
                {progress.weapon.rarity} · ${progress.weapon.price.toFixed(2)}
              </Text>
              <Text style={styles.copy}>{progress.weapon.description}</Text>
              {progress.weapon.imageLocalUri ? (
                <Image
                  source={{ uri: progress.weapon.imageLocalUri }}
                  style={styles.weaponImage}
                  resizeMode="contain"
                />
              ) : (
                <Text style={styles.copy}>Weapon image is not available locally yet.</Text>
              )}
            </>
          ) : (
            <Text style={styles.copy}>No premium weapon owned yet.</Text>
          )}
        </View>

        <Text style={styles.status}>{status}</Text>

        <Pressable
          style={[styles.button, busy ? styles.buttonDisabled : null]}
          onPress={() => void gainExperience()}
          disabled={busy}
        >
          <Text style={styles.buttonText}>Gain experience</Text>
        </Pressable>
        <Pressable
          style={[styles.button, busy ? styles.buttonDisabled : null]}
          onPress={() => void saveFile()}
          disabled={busy}
        >
          <Text style={styles.buttonText}>Save game progress</Text>
        </Pressable>
        <Pressable
          style={[styles.button, busy ? styles.buttonDisabled : null]}
          onPress={() => void loadFile()}
          disabled={busy}
        >
          <Text style={styles.buttonText}>Load game progress</Text>
        </Pressable>
        <Pressable
          style={[styles.button, styles.buttonAccent, busy ? styles.buttonDisabled : null]}
          onPress={() => void downloadWeapon()}
          disabled={busy}
        >
          <Text style={styles.buttonText}>
            {progress.weapon ? "Reload premium weapon" : "Buy premium weapon"}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#141821",
  },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 28,
    gap: 12,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  title: {
    color: "#f3e6c5",
    fontSize: 28,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 8,
  },
  copy: {
    color: "#f7f1e3",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  card: {
    borderWidth: 1,
    borderColor: "#8d8474",
    borderRadius: 14,
    padding: 14,
    gap: 6,
    backgroundColor: "#1d2430",
  },
  section: {
    color: "#f0c36a",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  stat: {
    color: "#f7f1e3",
    fontSize: 15,
    lineHeight: 22,
  },
  weaponImage: {
    width: "100%",
    height: 180,
    marginTop: 8,
  },
  status: {
    color: "#f0c36a",
    textAlign: "center",
    lineHeight: 20,
    minHeight: 40,
  },
  button: {
    borderWidth: 1,
    borderColor: "#f3e6c5",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#1d2430",
  },
  buttonAccent: {
    borderColor: "#f0c36a",
    backgroundColor: "#3a2a16",
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonText: {
    color: "#f3e6c5",
    fontSize: 15,
    fontWeight: "600",
  },
});
