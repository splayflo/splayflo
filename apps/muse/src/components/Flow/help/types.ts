/** What the help panel describes: which key names the keyboard has, and
    whether the main pointer is a finger. */
export type HelpDevice = {
  keys: "mac" | "pc";
  touch: boolean;
};
