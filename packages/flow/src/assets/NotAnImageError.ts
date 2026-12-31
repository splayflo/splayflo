/** Thrown by normalizeImage when the input is not a decodable image. */
export class NotAnImageError extends Error {
  constructor() {
    super("Input is not a decodable image");
    this.name = "NotAnImageError";
  }
}
