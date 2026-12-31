import {
  isModel3dDiagnostic,
  type Model3dDiagnostic,
  model3dDiagnosticMessage,
} from "./model3dDiagnostics";
import {
  isSegmentImageDiagnostic,
  type SegmentImageDiagnostic,
  segmentImageDiagnosticMessage,
} from "./segmentImageDiagnostics";

export type GenerationDiagnostic = Model3dDiagnostic | SegmentImageDiagnostic;

export function isGenerationDiagnostic(
  value: unknown
): value is GenerationDiagnostic {
  return isModel3dDiagnostic(value) || isSegmentImageDiagnostic(value);
}

export function generationDiagnosticMessage(code: GenerationDiagnostic) {
  return isModel3dDiagnostic(code)
    ? model3dDiagnosticMessage(code)
    : segmentImageDiagnosticMessage(code);
}
