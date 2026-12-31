export type MuseNoteState = {
  kind: "textEditor";
  name: string;
  nameCleared: boolean;
  helpText: string;
  value: string;
};

export const MUSE_NOTE_WIDTH = 384;
export const MUSE_NOTE_HEIGHT = 360;

export function createMuseNoteState(): MuseNoteState {
  return {
    kind: "textEditor",
    name: "",
    nameCleared: false,
    helpText: "Author markdown that flows downstream.",
    value: "",
  };
}
