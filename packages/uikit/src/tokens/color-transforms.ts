import type { Oklch } from "culori";

export type StepTransform = (color: Oklch, step: number) => Oklch;

export interface ScaleConfig {
  transform?: StepTransform;
  extraSteps?: StepTransform[];
}

export const transforms: Record<string, ScaleConfig> = {
  gray: {
    transform: (color, step) => ({
      ...color,
      h: 260,
      c: step <= 2 ? 0.005 : step <= 6 ? 0.008 : 0.01,
    }),
  },
  yellow: {
    transform: (color) => color,
    extraSteps: [(color) => ({ ...color, l: Math.max(0, color.l - 0.08) })],
  },
  purple: {
    transform: (color) => color,
    extraSteps: [(color) => ({ ...color, l: Math.max(0, color.l - 0.08) })],
  },
  iris: {
    transform: (color) => color,
    extraSteps: [(color) => ({ ...color, l: Math.max(0, color.l - 0.08) })],
  },
  violet: {
    transform: (color) => color,
  },
  red: {
    transform: (color) => color,
  },
  green: {
    transform: (color) => color,
  },
  blue: {
    transform: (color) => color,
  },
  orange: {
    transform: (color) => color,
  },
  amber: {
    transform: (color) => color,
  },
  teal: {
    transform: (color) => color,
  },
  cyan: {
    transform: (color) => color,
  },
  pink: {
    transform: (color) => color,
  },
  indigo: {
    transform: (color) => color,
  },
};
