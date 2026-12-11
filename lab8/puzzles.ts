export type Puzzle = {
  id: string;
  prompt: string;
  answers: readonly string[];
};

export const PUZZLES: readonly Puzzle[] = [
  {
    id: "statue",
    prompt:
      "The stone figure before you never takes a step. What is it: has 754 legs, but does not move?",
    answers: ["statue", "a statue", "the statue", "sphinx", "a sphinx", "the sphinx"],
  },
  {
    id: "human",
    prompt:
      "What walks on four legs in the morning, two legs at noon, and three legs in the evening?",
    answers: ["man", "a man", "human", "a human", "person", "a person", "mankind"],
  },
  {
    id: "clock",
    prompt: "What has a face and two hands, but cannot clap?",
    answers: ["clock", "a clock", "the clock"],
  },
];

export const PUZZLE_SECONDS = 30;
