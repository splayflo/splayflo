export const MODEL3D_CREATION_REVISION = 1;
export const MODEL3D_REVISION_HEADER = "X-Splayflo-Model3d-Revision";
export const GENERATION_DIAGNOSTIC_HEADER = "X-Splayflo-Generation-Diagnostic";
export const MODEL3D_NO_MATCH = "model3d_no_match";

const messages = {
  [MODEL3D_NO_MATCH]:
    "SAM 3D couldn’t find the object in this picture. Try a more specific description or a clearer picture.",
  model3d_picture_type: "Use a valid JPEG, PNG, or WebP for Picture.",
  model3d_picture_dimensions:
    "Picture is too large in pixels. Use a smaller image.",
  model3d_picture_bytes: "Picture is over 20 MiB. Use a smaller image.",
  model3d_converted_bytes:
    "Picture is over 20 MiB after conversion. Use a smaller image.",
  model3d_settings:
    "Muse couldn’t use these 3D Model settings. Check the settings and try again.",
  model3d_client_update: "Reload Muse and start a new 3D Model run.",
  model3d_provider_failed:
    "fal couldn’t generate the model. Start a new run to try again.",
  model3d_expired_result: "The model result expired at fal.",
  model3d_invalid_result: "Muse couldn’t open the model fal returned.",
  model3d_filing: "Muse couldn’t save the model yet.",
};

export type Model3dDiagnostic = keyof typeof messages;
export const MODEL3D_ADMISSION_FALLBACK =
  "Muse couldn’t use this picture or these settings. Check the Picture and try again.";

export function isModel3dDiagnostic(
  value: unknown
): value is Model3dDiagnostic {
  return typeof value === "string" && Object.hasOwn(messages, value);
}

export function model3dDiagnosticMessage(code: Model3dDiagnostic): string {
  return messages[code];
}
