import { shadeStep } from "@/lib/moves-together";

/** One blue, deeper for a closer link. A link the opposite way also gets a dashed outline, so it does not rest on colour. */
const STEPS = [
  "bg-blue-50 dark:bg-blue-950/30", "bg-blue-100 dark:bg-blue-950/80", "bg-blue-200 dark:bg-blue-900",
  "bg-blue-300 dark:bg-blue-800", "bg-blue-400 dark:bg-blue-700",
];
export const shade = (correlation: number): string =>
  `${STEPS[shadeStep(correlation)]} ${correlation <= -0.3 ? "border-2 border-dashed border-foreground/60" : "border-2 border-transparent"}`;
