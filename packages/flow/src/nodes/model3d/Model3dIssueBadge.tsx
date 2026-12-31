import {
  isModel3dDiagnostic,
  MODEL3D_NO_MATCH,
  type Model3dDiagnostic,
  model3dDiagnosticMessage,
} from "@splayflo/wire";
import {
  type IssueCopy,
  MediaRunIssueBadge,
  type MediaRunIssueBadgeProps,
} from "@/nodes/llm/generation/MediaRunIssueBadge";

const DIAGNOSTIC_LABELS = {
  [MODEL3D_NO_MATCH]: "No match",
  model3d_picture_type: "Unsupported picture",
  model3d_picture_dimensions: "Picture too large",
  model3d_picture_bytes: "Picture too large",
  model3d_converted_bytes: "Picture too large",
  model3d_settings: "Check settings",
  model3d_client_update: "Reload Muse",
  model3d_provider_failed: "Run failed",
  model3d_expired_result: "Model expired",
  model3d_invalid_result: "Model unreadable",
  model3d_filing: "Save blocked",
} satisfies Record<Model3dDiagnostic, string>;

function diagnosticCopy(code: Model3dDiagnostic): IssueCopy {
  return code === MODEL3D_NO_MATCH
    ? {
        label: DIAGNOSTIC_LABELS[code],
        title: "SAM 3D couldn’t find the object",
        detail: "Try a more specific description or a clearer picture.",
      }
    : {
        label: DIAGNOSTIC_LABELS[code],
        detail: model3dDiagnosticMessage(code),
      };
}

export type Model3dIssueBadgeProps = Omit<
  MediaRunIssueBadgeProps,
  "nodeLabel" | "output" | "describeDiagnostic" | "runError"
> & {
  runError: string | null;
};

export function Model3dIssueBadge({
  runError,
  ...props
}: Model3dIssueBadgeProps) {
  return (
    <MediaRunIssueBadge
      {...props}
      describeDiagnostic={(code) =>
        isModel3dDiagnostic(code) ? diagnosticCopy(code) : null
      }
      nodeLabel="3D Model"
      output="model"
      runError={
        runError === null ? null : { label: "Run failed", detail: runError }
      }
    />
  );
}
