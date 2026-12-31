import type { Transition, Variants } from "motion/react";

/** Every duration of the motion system, in milliseconds. */
export const MOTION_MS = {
  feedback: 150,
  popoverIn: 150,
  popoverOut: 100,
  dialogIn: 200,
  dialogOut: 150,
  overlayIn: 200,
  overlayOut: 150,
  popIn: 280,
  popOut: 140,
  nodeEnter: 150,
  nodeExit: 100,
  toastIn: 200,
  toastOut: 150,
  progress: 300,
  camera: 300,
  route: 350,
  flash: 300,
  spin: 800,
} satisfies Record<string, number>;

type CubicBezier = [number, number, number, number];

export const MOTION_EASE = {
  enter: [0.22, 1, 0.36, 1],
  exit: [0.4, 0, 1, 1],
  move: [0.65, 0, 0.35, 1],
  route: [0.2, 0, 0, 1],
} satisfies Record<string, CubicBezier>;

/** Pacing for the camera pattern when an authored tour moves across the canvas. */
export const MOTION_CAMERA_TOUR = {
  minMs: 900,
  maxMs: 2400,
  msPerDistance: 900,
  ease: (time: number) => time * time * (3 - 2 * time),
};

export const MOTION_SPRING = {
  settle: { type: "spring", stiffness: 420, damping: 36 },
  lift: { type: "spring", stiffness: 720, damping: 80 },
  /**
   * Viewer cards resize to fit their media with a spring that has no bounce.
   * The resize looks complete after 0.35 s and settles in about 0.6 s.
   */
  resize: { type: "spring", visualDuration: 0.35, bounce: 0 },
} satisfies Record<string, Transition>;

export const MOTION_SCALE = {
  popover: 0.97,
  dialog: 0.97,
  overlay: 0.98,
  nodeEnter: 0.97,
} satisfies Record<string, number>;

const enterTransition = (ms: number) => ({
  duration: ms / 1000,
  ease: MOTION_EASE.enter,
});

const exitTransition = (ms: number) => ({
  duration: ms / 1000,
  ease: MOTION_EASE.exit,
});

/** Reserve space before showing a complete field; fade before releasing it.
 * Motion owns orchestration and reversal, including a reopen during exit. */
export const MOTION_WHOLE_REVEAL = {
  container: {
    closed: {
      gridTemplateRows: "0fr",
      transition: {
        ...exitTransition(MOTION_MS.popoverOut),
        when: "afterChildren",
      },
    },
    open: {
      gridTemplateRows: "1fr",
      transition: {
        ...enterTransition(MOTION_MS.popoverIn),
        when: "beforeChildren",
      },
    },
  },
  content: {
    closed: { opacity: 0, transition: exitTransition(MOTION_MS.popoverOut) },
    open: { opacity: 1, transition: enterTransition(MOTION_MS.popoverIn) },
  },
} satisfies Record<string, Variants>;

/** Fade one field out, transfer its space, then reveal the next field. */
export const MOTION_INSTRUCTION_HANDOFF = {
  fadeOut: MOTION_MS.popoverOut,
  transfer: MOTION_MS.popoverOut,
  fadeIn: MOTION_MS.popoverIn,
} satisfies Record<string, number>;

/** Ready `motion` props: enter eases out, exit eases in and runs shorter. */
export const MOTION_PATTERNS = {
  popover: {
    initial: { opacity: 0, scale: MOTION_SCALE.popover },
    animate: {
      opacity: 1,
      scale: 1,
      transition: enterTransition(MOTION_MS.popoverIn),
    },
    exit: { opacity: 0, transition: exitTransition(MOTION_MS.popoverOut) },
  },
  dialog: {
    initial: { opacity: 0, scale: MOTION_SCALE.dialog },
    animate: {
      opacity: 1,
      scale: 1,
      transition: enterTransition(MOTION_MS.dialogIn),
    },
    exit: { opacity: 0, transition: exitTransition(MOTION_MS.dialogOut) },
  },
  overlay: {
    initial: { opacity: 0, scale: MOTION_SCALE.overlay },
    animate: {
      opacity: 1,
      scale: 1,
      transition: enterTransition(MOTION_MS.overlayIn),
    },
    exit: { opacity: 0, transition: exitTransition(MOTION_MS.overlayOut) },
  },
  backdrop: {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: enterTransition(MOTION_MS.overlayIn) },
    exit: { opacity: 0, transition: exitTransition(MOTION_MS.overlayOut) },
  },
  scrim: {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: enterTransition(MOTION_MS.dialogIn) },
    exit: { opacity: 0, transition: exitTransition(MOTION_MS.dialogOut) },
  },
  nodeEnter: {
    initial: { opacity: 0, scale: MOTION_SCALE.nodeEnter },
    animate: {
      opacity: 1,
      scale: 1,
      transition: enterTransition(MOTION_MS.nodeEnter),
    },
  },
  nodeExit: {
    exit: { opacity: 0, transition: exitTransition(MOTION_MS.nodeExit) },
  },
  expand: {
    initial: { height: 0, opacity: 0 },
    animate: {
      height: "auto",
      opacity: 1,
      transition: MOTION_SPRING.resize,
    },
    exit: { height: 0, opacity: 0, transition: MOTION_SPRING.resize },
  },
} satisfies Record<
  string,
  {
    initial?: Record<string, unknown>;
    animate?: Record<string, unknown>;
    exit?: Record<string, unknown>;
  }
>;

/** Default for every `motion` component under `MotionProvider`. */
export const MOTION_DEFAULT_TRANSITION = {
  duration: MOTION_MS.popoverIn / 1000,
  ease: MOTION_EASE.enter,
} satisfies Transition;
