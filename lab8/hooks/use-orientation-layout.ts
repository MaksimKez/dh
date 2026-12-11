import { useWindowDimensions } from "react-native";

export function useOrientationLayout() {
  const { width, height } = useWindowDimensions();
  const landscape = width > height;

  return {
    landscape,
    imageSide: landscape ? ("right" as const) : ("top" as const),
    direction: landscape ? ("row" as const) : ("column" as const),
  };
}
