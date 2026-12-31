import {
  type Model3dDiagnostic,
  model3dDiagnosticMessage,
} from "@splayflo/wire";

export class MeshyPictureFailure extends Error {
  constructor(readonly diagnostic: Model3dDiagnostic) {
    super(model3dDiagnosticMessage(diagnostic));
  }
}
