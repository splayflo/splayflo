/** A replacement must roll back if one of its rows cannot commit. */
export class CanvasReplacementRejected extends Error {
  constructor() {
    super("A canvas replacement row could not be committed");
    this.name = "CanvasReplacementRejected";
  }
}
