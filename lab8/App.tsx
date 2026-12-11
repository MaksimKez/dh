import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import SphinxScreen from "./index";

export default function App() {
  return (
    <SafeAreaProvider>
      <SphinxScreen />
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}
