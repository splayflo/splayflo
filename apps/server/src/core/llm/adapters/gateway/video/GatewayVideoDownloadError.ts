/**
 * Tags every failure of our own download function. Always `unknown`: by the
 * time the download runs, the model has already returned a video reference, so
 * generation happened and was billed even though no bytes reached us.
 */
export class GatewayVideoDownloadError extends Error {
  readonly name = "GatewayVideoDownloadError";

  static isInstance(error: unknown): error is GatewayVideoDownloadError {
    return error instanceof GatewayVideoDownloadError;
  }
}
