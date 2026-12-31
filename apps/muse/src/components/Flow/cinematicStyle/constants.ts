import type { CinematicStylePreset } from "@splayflo/uikit";
import type { CinematicStyleSettings } from "./types";

export const CINEMATIC_STYLE_PRESETS = [
  {
    id: "teal-orange",
    label: "Teal & Orange",
    set: "grade",
    colors: ["#003033", "#1D777B", "#D78951", "#F3C898"],
    finish: "Firm S-curve contrast.",
  },
  {
    id: "bleach-bypass",
    label: "Bleach Bypass",
    set: "grade",
    colors: ["#0F1213", "#4D5456", "#929A9B", "#DFE2E0"],
    finish:
      "Color drained to half saturation, hard contrast, silvery highlights and dense crushed blacks.",
  },
  {
    id: "warm-negative",
    label: "Warm Negative",
    set: "grade",
    colors: ["#4C3734", "#A57B68", "#E5BAA2", "#F4EAD5"],
    finish: "Color-negative film: lifted milky blacks, creamy highlights.",
  },
  {
    id: "cool-negative",
    label: "Cool Negative",
    set: "grade",
    colors: ["#23312E", "#4C6B60", "#88A798", "#D7E6DD"],
    finish: "Low contrast, gentle highlight roll-off, restrained saturation.",
  },
  {
    id: "golden-hour",
    label: "Golden Hour",
    set: "grade",
    colors: ["#45240F", "#A06024", "#E69C3A", "#FFD986"],
    finish: "A warm cast across the whole frame, glowing highlights.",
  },
  {
    id: "day-for-night",
    label: "Day for Night",
    set: "grade",
    colors: ["#050C1E", "#142C55", "#355781", "#9AB4D0"],
    finish: "Underexposed and desaturated, with moonlit highlights.",
  },
  {
    id: "neon",
    label: "Neon",
    set: "grade",
    colors: ["#0B0614", "#591E66", "#DB2FB2", "#3FE4EC"],
    finish: "Near-black shadows, high contrast.",
  },
  {
    id: "nordic-cold",
    label: "Nordic Cold",
    set: "grade",
    colors: ["#252F37", "#4F606D", "#879CA8", "#D4DCE0"],
    finish: "Desaturated, flat soft contrast, pale skin.",
  },
  {
    id: "technicolor",
    label: "Technicolor",
    set: "grade",
    colors: ["#0B0C16", "#14359B", "#C21725", "#F3D173"],
    finish:
      "Three-strip Technicolor: dense saturated primaries, glossy skin tones, inky blacks.",
  },
  {
    id: "sickly-green",
    label: "Sickly Green",
    set: "grade",
    colors: ["#0C1A08", "#395728", "#809658", "#CFD5B0"],
    finish: "Cool pallid skin, hard contrast.",
  },
  {
    id: "faded-print",
    label: "Faded Print",
    set: "grade",
    colors: ["#5A4234", "#99714F", "#CCAC76", "#EADEB2"],
    finish: "A faded 1970s print: lifted blacks, low saturation.",
  },
  {
    id: "silver-mono",
    label: "Silver Mono",
    set: "grade",
    colors: ["#0D0D0D", "#555555", "#A4A4A4", "#EEEEEE"],
    finish: "Black and white: deep blacks to clean whites, fine film grain.",
  },
  {
    id: "pastel",
    label: "Pastel",
    set: "grade",
    colors: ["#C396AA", "#A0D1BA", "#B7DEF3", "#FFE7E6"],
    finish: "Bright high-key exposure, low contrast.",
  },
  {
    id: "film-noir",
    label: "Film Noir",
    set: "look",
    colors: ["#060606", "#2E2E2E", "#7A7A7A", "#E4E4E4"],
    finish:
      "Black and white, hard low-angle key light, deep shadows striped by venetian-blind slats, drifting smoke.",
  },
  {
    id: "anamorphic",
    label: "Anamorphic",
    set: "look",
    colors: ["#0C1723", "#224A71", "#5399D1", "#F3D2A4"],
    finish:
      "Anamorphic widescreen: oval bokeh, horizontal blue lens flares, shallow depth of field, high contrast.",
  },
  {
    id: "seventies-35mm",
    label: "70s 35mm",
    set: "look",
    colors: ["#422E1E", "#83623A", "#C29E6B", "#F0DCB1"],
    finish:
      "1970s 35mm: natural available light, faded color, visible grain, soft zoom-lens rendering.",
  },
  {
    id: "documentary-16mm",
    label: "Documentary",
    set: "look",
    colors: ["#2D291E", "#615E4B", "#98927E", "#D6D1C3"],
    finish:
      "16mm documentary: coarse grain, soft focus fall-off, mixed natural light, muted color.",
  },
  {
    id: "neon-night",
    label: "Neon Night",
    set: "look",
    colors: ["#070815", "#481E6C", "#CE35A8", "#44D4E2"],
    finish:
      "Practical neon light, wet reflective surfaces, haze catching the light, deep shadows.",
  },
  {
    id: "chiaroscuro",
    label: "Chiaroscuro",
    set: "look",
    colors: ["#080503", "#422616", "#9B673B", "#EDC388"],
    finish:
      "One soft side light from a window, deep fall-off into black, low-key.",
  },
  {
    id: "studio-glamour",
    label: "Studio Glamour",
    set: "look",
    colors: ["#121212", "#5D5D5D", "#B7B7B7", "#F5F5F5"],
    finish:
      "Black and white, butterfly key light, soft diffusion glow, polished highlights.",
  },
  {
    id: "western",
    label: "Western",
    set: "look",
    colors: ["#502F17", "#996937", "#CFAA77", "#F1E3C7"],
    finish: "Harsh overhead sun, short hard shadows, heat haze.",
  },
  {
    id: "cold-horror",
    label: "Cold Horror",
    set: "look",
    colors: ["#020C09", "#0E2F2A", "#3E675C", "#ACC4BB"],
    finish:
      "One hard practical light, faces lit from below, large areas of darkness.",
  },
  {
    id: "dream-haze",
    label: "Dream Haze",
    set: "look",
    colors: ["#7D5E72", "#BA90A7", "#EFC7B9", "#F9F1E3"],
    finish:
      "Halation around highlights, hazy diffusion, warm backlight, soft bloom.",
  },
  {
    id: "storybook",
    label: "Storybook",
    set: "look",
    colors: ["#AB6D6C", "#8ABFA2", "#E0D0A5", "#FFE4DF"],
    finish:
      "Centered symmetrical framing, flat frontal composition, even soft light.",
  },
] satisfies readonly CinematicStylePreset[];

export const DEFAULT_CINEMATIC_STYLE_SETTINGS = {
  source: "preset",
  presetId: null,
  presetColors: null,
  imagePoints: [],
  imageAssetId: null,
  restyle: false,
} satisfies CinematicStyleSettings;

export const CINEMATIC_STYLE_UNDOABLE_KEYS = [
  "source",
  "presetId",
  "presetColors",
  "imagePoints",
  "imageAssetId",
  "restyle",
] satisfies readonly (keyof CinematicStyleSettings)[];

/** Written by the node from its settings; every device recomputes it. */
export const CINEMATIC_STYLE_LOCAL_KEYS = ["value"] satisfies readonly string[];

/** The Style text around the palette (spec 2026-10-15, "The Style text"). */
export const CINEMATIC_STYLE_WORDING = {
  restyle: {
    grade:
      "Keep the supplied image's subjects, composition and lighting; change only its colors to this palette.",
    look: "Keep the supplied image's subjects and composition; restyle its light, color and texture to match this palette.",
  },
  palette: "Color palette:",
} satisfies {
  restyle: Record<"grade" | "look", string>;
  palette: string;
};

export const CINEMATIC_STYLE_NOTICES = {
  waiting: "Waiting for image",
  loading: "Loading the picture…",
  missing:
    "Image missing from this browser. Re-import it or run its source again.",
  stale:
    "These colors came from another picture. Press Pick colors to pick from this one.",
} satisfies Record<string, string>;
