import { useCallback } from "react";

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!?]+$/g, "");
}

export function useAnswerCheck(answers: readonly string[]) {
  const check = useCallback(
    (raw: string) => {
      const given = normalize(raw);
      if (!given) {
        return false;
      }
      return answers.some((answer) => normalize(answer) === given);
    },
    [answers]
  );

  return { check };
}
