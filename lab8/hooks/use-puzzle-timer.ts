import { useEffect, useRef, useState } from "react";

export function usePuzzleTimer(seconds: number, puzzleId: string, running: boolean, onExpire: () => void) {
  const [remaining, setRemaining] = useState(seconds);
  const seenPuzzle = useRef(puzzleId);
  const expireRef = useRef(onExpire);
  const fired = useRef(false);

  expireRef.current = onExpire;

  if (seenPuzzle.current !== puzzleId) {
    seenPuzzle.current = puzzleId;
    fired.current = false;
    setRemaining(seconds);
  }

  useEffect(() => {
    if (!running) {
      return;
    }
    if (remaining <= 0) {
      if (!fired.current) {
        fired.current = true;
        expireRef.current();
      }
      return;
    }
    const timer = setTimeout(() => setRemaining((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining, running]);

  function reset() {
    fired.current = false;
    setRemaining(seconds);
  }

  return { remaining, reset };
}
