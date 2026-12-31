// Original SplayFlo glyphs. The controls supply color and accessible names.
import { createIcon } from "./createIcon";

export type IconComponent = ReturnType<typeof createIcon>;

// Navigation and editing
export const ArrowDownUp = createIcon(
  "M7 4v16l-4-4m4 4 4-4M17 20V4l-4 4m4-4 4 4"
);
export const ArrowUpDown = createIcon(
  "M7 20V4L3 8m4-4 4 4M17 4v16l-4-4m4 4 4-4"
);
export const ArrowRight = createIcon("M3.5 12h17M14 5.5l6.5 6.5-6.5 6.5");
export const ArrowUp = createIcon("M12 20.5v-17m-6.5 6.5L12 3.5l6.5 6.5");
export const ArrowDown = createIcon("M12 3.5v17m-6.5-6.5 6.5 6.5 6.5-6.5");
export const ArrowUpFromLine = createIcon(
  "M4 20h16M12 15.5v-12m-5.5 5.5L12 3.5 17.5 9"
);
export const ArrowUpRight = createIcon("M5.5 18.5l13-13M7 5.5h11.5V17");
export const MoveUpRight = createIcon("M4 20 20 4M11 4h9v9");
export const ChevronDown = createIcon("M5.5 9 12 15.5 18.5 9");
export const ChevronLeft = createIcon("M15 5.5 8.5 12 15 18.5");
export const ChevronRight = createIcon("M9 5.5l6.5 6.5L9 18.5");
export const ChevronUp = createIcon("M5.5 15 12 8.5 18.5 15");
export const ChevronsUpDown = createIcon(
  "M7.5 8.75 12 4l4.5 4.75m-9 6.5L12 20l4.5-4.75"
);
export const MoveHorizontal = createIcon("M2 12h20m-4-4 4 4-4 4M6 8l-4 4 4 4");
export const Plus = createIcon("M4.5 12h15M12 4.5v15");
export const Minus = createIcon("M4.5 12h15");
export const X = createIcon("M5 5l14 14m0-14L5 19");
export const Check = createIcon("M3.5 12.5 9 18 20.5 6.5");
export const Ellipsis = createIcon(
  "M5.3 12a.8.8 0 1 1-1.6 0 .8.8 0 1 1 1.6 0M12.8 12a.8.8 0 1 1-1.6 0 .8.8 0 1 1 1.6 0M20.3 12a.8.8 0 1 1-1.6 0 .8.8 0 1 1 1.6 0"
);
export const GripVertical = createIcon(
  "M9.5 5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0M15.5 5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0M9.5 12a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0M15.5 12a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0M9.5 19a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0M15.5 19a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0"
);
export const Undo2 = createIcon("M8.5 4.5 3 10l5.5 5.5M3 10h10q8 0 8 9");
export const Redo2 = createIcon("M15.5 4.5 21 10l-5.5 5.5M21 10H11q-8 0-8 9");
export const RotateCw = createIcon(
  "M20 11a8.25 8.25 0 1 0-1.6 6M20 5.5V11h-5.5"
);
export const RotateCcw = createIcon("M4 11a8.25 8.25 0 1 1 1.6 6M4 5.5V11h5.5");
export const RefreshCw = createIcon(
  "M4 9a8.8 8.8 0 0 1 15-2l1.5 2m0-5v5h-5M20 15a8.8 8.8 0 0 1-15 2l-1.5-2m0 5v-5h5"
);
export const Repeat = createIcon(
  "M4 12V9q0-3 3-3h13l-3.5-3.5M20 6l-3.5 3.5M20 12v3q0 3-3 3H4l3.5-3.5M4 18l3.5 3.5"
);
export const Repeat2 = createIcon(
  "M3 9q0-4 4-4h10q4 0 4 4v3l-3-3m3 3 2-3M21 15q0 4-4 4H7q-4 0-4-4v-3l3 3m-3-3-2 3"
);
export const Replace = createIcon(
  "M3 4h7v7H3zM14 13h7v7h-7zM14 5h4q2 0 2 2v2m-2-2 2 2 2-2M10 19H6q-2 0-2-2v-2m-2 2 2-2 2 2"
);
export const Pencil = createIcon(
  "M4.5 14.5 15.75 3.25q1.25-1.25 2.5 0l2.5 2.5q1.25 1.25 0 2.5L9.5 19.5 3 21zM13 6l5 5"
);
export const Copy = createIcon(
  "M9 8h10q2 0 2 2v9q0 2-2 2H9q-2 0-2-2v-9q0-2 2-2ZM3 15V5q0-2 2-2h10"
);
export const CopyPlus = createIcon(
  "M6.5 16H5q-2 0-2-2V5q0-2 2-2h9q2 0 2 2v1.5M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM11.5 14.5h6m-3-3v6"
);
export const Trash2 = createIcon(
  "M3.5 6.5h17M9 6V3h6v3m-9.5 1 .8 12q.1 2 2.1 2h7.2q2 0 2.1-2l.8-12M10 10v7m4-7v7"
);
export const TrashX = createIcon(
  "M3.5 6.5h17M9 6V3h6v3m-9.5 1 .8 12q.1 2 2.1 2h7.2q2 0 2.1-2l.8-12M10 11l4 5m0-5-4 5"
);
export const Magnet = createIcon(
  "M4 4h5v9a3 3 0 1 0 6 0V4h5v9a8 8 0 1 1-16 0ZM4 8.5h5m6 0h5"
);
export const UnfoldHorizontal = createIcon(
  "M3 5v14m18-14v14M6 12h12m-9-3-3 3 3 3m6-6 3 3-3 3"
);
export const Scissors = createIcon(
  "M9.5 6.5a3 3 0 1 1-6 0 3 3 0 1 1 6 0m0 11a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 8l12 11M9 16 21 5"
);
export const Search = createIcon(
  "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5"
);
export const ExternalLink = createIcon(
  "M11 4H6q-3 0-3 3v11q0 3 3 3h11q3 0 3-3v-5M11 13 21 3m-7 0h7v7"
);
export const FolderOpen = createIcon(
  "M3 18V6q0-2 2-2h4l3 3h6q2 0 2 2M3 20l3-9h16l-3 9z"
);
export const Download = createIcon(
  "M12 3v12m-5-5 5 5 5-5M3 15v3q0 2 2 2h14q2 0 2-2v-3"
);
export const Upload = createIcon(
  "M12 15V3m-5 5 5-5 5 5M3 15v3q0 2 2 2h14q2 0 2-2v-3"
);
export const Pin = createIcon("M7 3h10M8 3v8l-3 4h14l-3-4V3m-4 12v6");
export const Lock = createIcon(
  "M8 10V7a4 4 0 0 1 8 0v3M5 10h14v9q0 2-2 2H7q-2 0-2-2zM12 14v3"
);
export const LockOpen = createIcon(
  "M8 10V7a4 4 0 0 1 8 0M5 10h14v9q0 2-2 2H7q-2 0-2-2zM12 14v3"
);
export const Cable = createIcon(
  "M6 2v4M3 2v4M2 6h6v2a3 3 0 0 1-6 0zM5 11v5a3.5 3.5 0 1 0 7 0V8a3.5 3.5 0 0 1 7 0v5m-3 6v-3a3 3 0 0 1 6 0v3zm1.5 0v3m3-3v3"
);
export const Server = createIcon(
  "M3 4h18v6H3zM3 14h18v6H3zM6.5 7h.25M6.5 17h.25M11 7h6M11 17h6"
);
export const Settings2 = createIcon(
  "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0"
);
export const Dices = createIcon(
  "M3 9h12v12H3zM8 6l9-4 5 11-4 2M6.5 12.5h.2M9 15h.2M11.5 17.5h.2M16 6h.2"
);

// State
export const Circle = createIcon("M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0");
export const CircleDot = createIcon(
  "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0"
);
export const CircleCheck = createIcon(
  "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M7.75 12.25 11 15.5l5.5-6.5"
);
export const CircleAlert = createIcon(
  "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7.5v5m0 3.5v.1"
);
export const CircleHelp = createIcon(
  "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 10a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3v.1"
);
export const Info = createIcon(
  "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 11h2v5m-2 0h4m-2-9v.15"
);
export const TriangleAlert = createIcon(
  "M10.3 4.3q1.7-3 3.4 0l8 14Q23 21 20 21H4q-3 0-1.7-2.7zM12 9v4.5m0 3.5v.1"
);
export const OctagonX = createIcon(
  "M8 3h8l5 5v8l-5 5H8l-5-5V8zM9 9l6 6m0-6-6 6"
);
export const Loader = createIcon("M12 3a9 9 0 1 1-8 4.9M5 5l.2-.15");
export const LoaderCircle = createIcon("M20 12a8 8 0 1 1-8-8");
export const Square = createIcon(
  "M6 3.5h12q2.5 0 2.5 2.5v12q0 2.5-2.5 2.5H6q-2.5 0-2.5-2.5V6Q3.5 3.5 6 3.5Z"
);
export const SquareCheck = createIcon(
  "M6 3.5h12q2.5 0 2.5 2.5v12q0 2.5-2.5 2.5H6q-2.5 0-2.5-2.5V6Q3.5 3.5 6 3.5ZM7 12.5l3.5 3.5L17 8.5"
);
export const SquareDashed = createIcon(
  "M3.5 7V5q0-1.5 1.5-1.5h2m3 0h4m3 0h2q1.5 0 1.5 1.5v2m0 3v4m0 3v2q0 1.5-1.5 1.5h-2m-3 0h-4m-3 0H5q-1.5 0-1.5-1.5v-2m0-3v-4"
);
export const DiamondPlus = createIcon("M12 2l10 10-10 10L2 12zM8 12h8m-4-4v8");
export const Sparkle = createIcon(
  "M12 2Q13 11 22 12 13 13 12 22 11 13 2 12 11 11 12 2Z"
);
export const Sparkles = createIcon(
  "M9 5Q10 13 16 14 10 15 9 22 8 15 2 14 8 13 9 5ZM18 2v8m-4-4h8M19 17v4m-2-2h4"
);
export const Sun = createIcon(
  "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"
);
export const Moon = createIcon(
  "M10 3a9.25 9.25 0 1 0 11 11Q16 16 12.5 12 9 9 10 3Z"
);
export const Eclipse = createIcon(
  "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M13 3Q6 12 13 21m2-13 1 1m-2 3 2 2"
);

// Canvas
export const Columns2 = createIcon(
  "M6 3.5h12q2.5 0 2.5 2.5v12q0 2.5-2.5 2.5H6q-2.5 0-2.5-2.5V6Q3.5 3.5 6 3.5ZM12 4v16"
);
export const PanelLeftOpen = createIcon(
  "M6 3.5h12q2.5 0 2.5 2.5v12q0 2.5-2.5 2.5H6q-2.5 0-2.5-2.5V6Q3.5 3.5 6 3.5ZM9 4v16m4-11 3 3-3 3"
);
export const PanelLeftClose = createIcon(
  "M6 3.5h12q2.5 0 2.5 2.5v12q0 2.5-2.5 2.5H6q-2.5 0-2.5-2.5V6Q3.5 3.5 6 3.5ZM9 4v16m7-11-3 3 3 3"
);
export const LayoutGrid = createIcon(
  "M3.5 3.5H10V10H3.5zM14 3.5h6.5V10H14zM3.5 14H10v6.5H3.5zM14 14h6.5v6.5H14z"
);
export const Grid3x3 = createIcon(
  "M6 3.5h12q2.5 0 2.5 2.5v12q0 2.5-2.5 2.5H6q-2.5 0-2.5-2.5V6Q3.5 3.5 6 3.5ZM9 4v16m6-16v16M4 9h16M4 15h16"
);
export const Maximize = createIcon("M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6");
export const Maximize2 = createIcon(
  "M13 4h7v7m0-7-7.5 7.5M11 20H4v-7m0 7 7.5-7.5"
);
export const Minimize2 = createIcon("M21 3l-7 7m0-6v6h6M3 21l7-7m-6 0h6v6");
export const Scan = createIcon(
  "M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3"
);
export const ScanSearch = createIcon(
  "M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M14.5 11a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M14 14l3 3"
);
export const Expand = createIcon(
  "M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M3 3l6 6m6 6 6 6M3 21l6-6m6-6 6-6"
);
export const Shrink = createIcon(
  "M3 3l6 6V4M9 9H4m17-6-6 6V4m0 5h5m1 12-6-6v5m0-5h5M3 21l6-6v5m0-5H4"
);
export const FlipHorizontal2 = createIcon(
  "M12 3v2m0 4v2m0 4v2m0 4v.1M8 5 3 18h5zM16 5l5 13h-5z"
);
export const FlipVertical2 = createIcon(
  "M3 12h2m4 0h2m4 0h2m4 0h.1M5 8l13-5v5zM5 16l13 5v-5z"
);
export const LocateFixed = createIcon(
  "M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 2v3m0 14v3M2 12h3m14 0h3M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0"
);
export const Crosshair = createIcon(
  "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v6m0 8v6M2 12h6m8 0h6"
);
export const ZoomIn = createIcon(
  "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5M7 10.5h7M10.5 7v7"
);
export const ZoomOut = createIcon(
  "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5M7 10.5h7"
);
export const Crop = createIcon("M6 2v16h16M2 6h16v16");
export const Group = createIcon(
  "M3.5 7V5q0-1.5 1.5-1.5h2m3 0h4m3 0h2q1.5 0 1.5 1.5v2m0 3v4m0 3v2q0 1.5-1.5 1.5h-2m-3 0h-4m-3 0H5q-1.5 0-1.5-1.5v-2m0-3v-4M8 8h5v5H8zM11 13v3h5v-5h-3"
);
export const Ungroup = createIcon(
  "M3 8V3h5m8 0h5v5m0 8v5h-5M3 16v5h5M6 6h4v4H6zM14 14h4v4h-4z"
);
export const Hand = createIcon(
  "M9 12V5a1.5 1.5 0 0 1 3 0v6-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-7 7h-1q-3 0-5-2l-5-6q-1-2 1-3 1-.5 2 1l3 3z"
);
export const MousePointer2 = createIcon("M3 3l18 8-8 2-2 8z");
export const Box = createIcon(
  "M12 2.5 21 7v10l-9 4.5L3 17V7zM3 7l9 4.5L21 7m-9 4.5v10"
);
export const Rotate3d = createIcon(
  "M12 3l6 3v6l-6 3-6-3V6zM6 6l6 3 6-3m-6 3v6M3 12q-4 8 9 8 13 0 9-8m-13 5 4 3-4 2"
);

// Media
export const Image = createIcon(
  "M6 3.5h12q2.5 0 2.5 2.5v12q0 2.5-2.5 2.5H6q-2.5 0-2.5-2.5V6Q3.5 3.5 6 3.5ZM4 17l5-5 4 4 3-3 4 4M16.5 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0"
);
export const ImageOff = createIcon(
  "M3 3l18 18M3.5 8v10q0 2.5 2.5 2.5h10M8 3.5h10q2.5 0 2.5 2.5v10M4 17l5-5 3.5 3.5m4-7a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0"
);
export const ImagePlus = createIcon(
  "M11 4H6q-3 0-3 3v11q0 3 3 3h12q3 0 3-3v-6M3 17l5-5 5 5 3-3 5 5M8 8h.2M18 2v8m-4-4h8"
);
export const Mountain = createIcon(
  "M2.5 19 10 5l4.5 8L17 9l5 10zM7 11h6M18 4h.3"
);
export const GalleryHorizontalEnd = createIcon(
  "M4 5h10q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2zM19 6v12m3-10v8M3 16l4-4 3 3 2-2 3 3M11 9h.25"
);
export const Eye = createIcon(
  "M2 12Q12-2 22 12 12 26 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0"
);
export const EyeOff = createIcon(
  "M3 3l18 18M6 7.5Q4 9 2 12q5.5 8 13 6.5M10 5.5Q17 4 22 12l-3.5 4M9 10a3.5 3.5 0 0 0 5 5"
);
export const Play = createIcon(
  "M6 4q0-1.6 1.5-.8L20 11q1.5 1 0 2L7.5 20.8Q6 21.6 6 20z"
);
export const Pause = createIcon("M5 4h4v16H5zM15 4h4v16h-4z");
export const StepBack = createIcon("M5 4v16M19 4 8.5 12 19 20z");
export const StepForward = createIcon("M19 4v16M5 4l10.5 8L5 20z");
export const Clapperboard = createIcon(
  "M3.5 9h17v9.5q0 2-2 2h-13q-2 0-2-2ZM3.5 9l-1-4L19 1.5l1 4ZM7 4l3.5 3.5M13 3l3.5 3.5M8 14h8"
);
export const Film = createIcon(
  "M6 3.5h12q2.5 0 2.5 2.5v12q0 2.5-2.5 2.5H6q-2.5 0-2.5-2.5V6Q3.5 3.5 6 3.5ZM8 4v16M16 4v16M4 9h4m8 0h4M4 15h4m8 0h4M8 12h8"
);
export const Video = createIcon(
  "M5 6h8q2 0 2 2v8q0 2-2 2H5q-2 0-2-2V8q0-2 2-2ZM15 10l6-3v10l-6-3"
);
export const FileAudio = createIcon(
  "M5 3h9l5 5v13H5zM14 3v5h5M9 13v3m3-5v7m3-5v3"
);
export const FileVideo = createIcon("M5 3h9l5 5v13H5zM14 3v5h5M10 11v7l5-3.5z");
export const FileImage = createIcon(
  "M5 3h9l5 5v13H5zM14 3v5h5M5 18l5-5 3.5 3.5L16 14l3 3M14 11h.2"
);
export const AudioLines = createIcon(
  "M3 10v4m4.5-9v14M12 8v8m4.5-13v18M21 10v4"
);
export const AudioWaveform = createIcon("M2 12h4l3-9 5 18 3-12 1.5 3H22");
export const Music2 = createIcon(
  "M12 16V3q1 4 7 4v4q-5 0-7-3m0 8q0 4-4 4-3 0-3-2.5T9 15h3"
);
export const Volume2 = createIcon(
  "M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6M19 5.5q6 6.5 0 13"
);
export const VolumeX = createIcon("M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6");

// Text
export const AtSign = createIcon(
  "M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0m0-4v5q0 3 2 3 3 0 3-4a9 9 0 1 0-4 7.5"
);
export const Bold = createIcon(
  "M6 4h7a4 4 0 0 1 0 8H6zm0 8h8.5a4 4 0 0 1 0 8H6z"
);
export const Italic = createIcon("M10 4h9m-14 16h9m.5-16-5 16");
export const Strikethrough = createIcon(
  "M17 6q-2-3-7-2c-4 .8-4 5 0 6M3 12h18m-7 0c7 2 5 8-2 8q-4 0-6-3"
);
export const Type = createIcon("M4 7V4h16v3m-8-3v16m-4 0h8");
export const RemoveFormatting = createIcon(
  "M4 6V3h16v3M13 3 8 20m-4 0h8m3-6 6 6m0-6-6 6"
);
export const Heading1 = createIcon("M3 5v14m9-14v14M3 12h9m4 0 3-2v9m-2 0h4");
export const Heading2 = createIcon(
  "M3 5v14m9-14v14M3 12h9m4 0a2.5 2.5 0 0 1 5 0q0 2-5 7h5"
);
export const Heading3 = createIcon(
  "M3 5v14m9-14v14M3 12h9m4-1q1-2 3-1.5c3 .5 2 4.5-1 4.5 4 0 3.5 5 .5 5q-2 0-2.5-1"
);
export const Hash = createIcon("M10 3 7 21m10-18-3 18M4 9h17M3 15h17");
export const Code = createIcon(
  "M7.5 6.5 2 12l5.5 5.5m9-11L22 12l-5.5 5.5M14 4l-4 16"
);
export const SquareCode = createIcon(
  "M6 3.5h12q2.5 0 2.5 2.5v12q0 2.5-2.5 2.5H6q-2.5 0-2.5-2.5V6Q3.5 3.5 6 3.5ZM10 9l-3 3 3 3m4-6 3 3-3 3"
);
export const List = createIcon(
  "M4 6h.25M4 12h.25M4 18h.25M9 6h12M9 12h12M9 18h12"
);
export const ListOrdered = createIcon(
  "M3 5l2-1v6m-2 5q0-2 2-2c4 0 0 4-2 6h4m3-13h11M10 12h11M10 18h11"
);
export const TextQuote = createIcon("M4 4v16M9 6h12M9 12h12M9 18h7");
export const Link = createIcon(
  "M9.5 8l2.5-2.5a4.6 4.6 0 1 1 6.5 6.5L16 14.5m-8-5L5.5 12a4.6 4.6 0 1 0 6.5 6.5l2.5-2.5M9 15l6-6"
);
export const Unlink2 = createIcon(
  "M10.5 7l2-2a4.6 4.6 0 1 1 6.5 6.5l-2 2m-10-3-2 2a4.6 4.6 0 1 0 6.5 6.5l2-2M3 3l18 18"
);

export { LoaderCircle as Loader2 };
