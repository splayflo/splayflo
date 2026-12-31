// Only the easing functions used by the editor.
declare module "d3-ease" {
  type Ease = (time: number) => number;
  interface Polynomial extends Ease {
    exponent(power: number): Polynomial;
  }
  export const easeBounceOut: Ease;
  export const easeCubicInOut: Ease;
  export const easeCubicOut: Ease;
  export const easeLinear: Ease;
  export const easePoly: Polynomial;
  export const easeSinInOut: Ease;
}

// The color build plugin converts a successfully parsed color to OKLCH
// before applying the editor's light and dark scale transforms.
declare module "culori" {
  interface ParsedColor {
    mode: string;
    alpha?: number;
  }
  export interface Oklch extends ParsedColor {
    mode: "oklch";
    l: number;
    c: number;
    h?: number;
  }
  export function parse(input: string): ParsedColor | undefined;
  export function converter(mode: "oklch"): (input: ParsedColor) => Oklch;
  export function clampChroma(color: Oklch, mode: "oklch"): Oklch;
  export function formatCss(color: Oklch): string;
}
