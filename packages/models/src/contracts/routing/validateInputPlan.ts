import { IMAGE_ROLES } from "@splayflo/models/contracts/constants";
import { imageInputSizeError } from "@splayflo/models/contracts/imageInputSizeError";
import { NANO_BANANA_3_MODEL } from "@splayflo/models/contracts/models/fal/nanoBanana3";
import type {
  InputAssignment,
  PendingInputRole,
  RoutingIssue,
  RoutingOperation,
  RoutingRequest,
} from "@splayflo/models/contracts/types";
import { isPositiveInteger } from "@splayflo/models/contracts/validation/isPositiveInteger";
import { settingValueInDomain } from "@splayflo/models/contracts/validation/settingValueInDomain";
import { formatMegabytes } from "./formatMegabytes";
import { imageRoleDurationLimit } from "./imageRoleDurationLimit";
import { routingPromptLength } from "./routingPromptLength";
import { seedVrSettingsIssues } from "./seedVrSettingsIssues";

export function validateInputPlan(
  operation: RoutingOperation,
  request: RoutingRequest,
  assignments: readonly InputAssignment[],
  pendingRoles: readonly PendingInputRole[] = []
): RoutingIssue[] {
  const issues: RoutingIssue[] = [];
  issues.push(...seedVrSettingsIssues(operation, request.settings));
  if (
    operation.textPolicy.kind === "none" &&
    (request.user.length > 0 || request.context.length > 0)
  ) {
    issues.push({
      code: "text_unsupported",
      inputKeys: [],
      message: "This operation does not accept User or Context text.",
    });
  }
  if (
    operation.textPolicy.kind === "prompt" &&
    operation.textPolicy.maxUtf8Bytes !== undefined &&
    routingPromptLength(request, "bytes") > operation.textPolicy.maxUtf8Bytes
  ) {
    issues.push({
      code: "text_unsupported",
      inputKeys: [],
      message: `The combined prompt exceeds the ${operation.textPolicy.maxUtf8Bytes.toLocaleString("en-US")}-byte UTF-8 limit.`,
    });
  }
  if (
    operation.textPolicy.kind === "prompt" &&
    operation.textPolicy.maxLength !== undefined &&
    routingPromptLength(request) > operation.textPolicy.maxLength
  ) {
    issues.push({
      code: "text_unsupported",
      inputKeys: [],
      message: `The combined prompt exceeds the ${operation.textPolicy.maxLength.toLocaleString("en-US")}-character limit.`,
    });
  }
  const keys = new Set<string>();
  for (const setting of request.settings) {
    const domain = Object.hasOwn(operation.settings, setting.key)
      ? operation.settings[setting.key]
      : undefined;
    if (!domain) {
      issues.push({
        code: "setting_unsupported",
        inputKeys: [],
        message: `Setting ${setting.key} is not supported.`,
      });
      continue;
    }
    if (
      keys.has(setting.key) ||
      !domain.allowedOrigins.includes(setting.origin) ||
      !settingValueInDomain(setting.value, domain)
    ) {
      issues.push({
        code: "setting_invalid",
        inputKeys: [],
        message: `Setting ${setting.key} is invalid.`,
      });
    }
    keys.add(setting.key);
  }
  if (
    operation.modelRef === NANO_BANANA_3_MODEL &&
    request.settings.find(({ key }) => key === "background")?.value ===
      "transparent" &&
    request.settings.find(({ key }) => key === "outputFormat")?.value !== "png"
  ) {
    issues.push({
      code: "setting_invalid",
      inputKeys: [],
      message: "Choose PNG for a transparent background.",
    });
  }
  const duration = request.settings.find(
    (setting) => setting.key === "duration"
  )?.value;
  if (typeof duration === "number") {
    for (const role of IMAGE_ROLES) {
      const cap = imageRoleDurationLimit(operation.constraints[role]);
      if (cap === undefined || duration <= cap) {
        continue;
      }
      const inputKeys = [...assignments, ...pendingRoles]
        .filter((use) => use.role === role)
        .map((use) => use.connectionKey);
      if (inputKeys.length > 0) {
        issues.push({
          code: "setting_invalid",
          inputKeys,
          message: `With this frame connected, choose a duration of ${cap} seconds or less.`,
        });
      }
    }
  }
  for (const assignment of assignments) {
    const role = assignment.role;
    if (role === "sourceVideo" || role === "referenceVideos") {
      issues.push(...videoIssues(operation, request, assignment));
      continue;
    }
    if (role === "prompt" || role === "context" || role === "cameraPath") {
      continue;
    }
    const facts = request.connections
      .find((connection) => connection.inputKey === assignment.connectionKey)
      ?.values.find(
        (value) => value.valueKey === assignment.valueKey
      )?.imageFacts;
    const constraints = operation.constraints[role];
    if (!constraints) {
      continue;
    }
    const scopes = [
      { name: "provider", limits: constraints.provider },
      { name: "host", limits: constraints.host },
      { name: "application", limits: constraints.application },
    ] satisfies {
      name: "provider" | "host" | "application";
      limits: typeof constraints.provider | undefined;
    }[];
    if (!facts) {
      if (
        scopes.some(
          ({ limits: scope }) =>
            scope?.alpha === "forbidden" ||
            scope?.rawDimensions?.kind === "known"
        )
      ) {
        issues.push({
          code: "media_invalid",
          inputKeys: [assignment.inputKey],
          message:
            "Input image facts are unavailable for the operation’s required checks.",
        });
      }
      continue;
    }
    for (const { name, limits: scope } of scopes) {
      if (!scope) {
        continue;
      }
      if (
        scope.maxBytes?.kind === "known" &&
        facts.bytes > scope.maxBytes.value
      ) {
        issues.push({
          code: "media_invalid",
          inputKeys: [assignment.inputKey],
          message: imageInputSizeError(facts.bytes, scope.maxBytes.value, name),
        });
        continue;
      }
      if (
        scope.maxPixels?.kind === "known" &&
        isPositiveInteger(facts.width) &&
        isPositiveInteger(facts.height) &&
        facts.width * facts.height > scope.maxPixels.value
      ) {
        issues.push({
          code: "media_invalid",
          inputKeys: [assignment.inputKey],
          message: `Input image exceeds the ${scope.maxPixels.value.toLocaleString("en-US")}-pixel limit.`,
        });
        continue;
      }
      const dimensions =
        scope.rawDimensions?.kind === "known"
          ? scope.rawDimensions.value
          : undefined;
      if (
        (scope.mimeTypes?.kind === "known" &&
          !scope.mimeTypes.value.includes(facts.mime)) ||
        (scope.alpha === "forbidden" && facts.alpha !== false) ||
        (dimensions &&
          ((dimensions.minWidth !== undefined &&
            (facts.width === undefined || facts.width < dimensions.minWidth)) ||
            (dimensions.maxWidth !== undefined &&
              (facts.width === undefined ||
                facts.width > dimensions.maxWidth)) ||
            (dimensions.minHeight !== undefined &&
              (facts.height === undefined ||
                facts.height < dimensions.minHeight)) ||
            (dimensions.maxHeight !== undefined &&
              (facts.height === undefined ||
                facts.height > dimensions.maxHeight))))
      ) {
        issues.push({
          code: "media_invalid",
          inputKeys: [assignment.inputKey],
          message: "Input image violates the operation's media limits.",
        });
      }
    }
  }
  return issues;
}

function videoIssues(
  operation: RoutingOperation,
  request: RoutingRequest,
  assignment: InputAssignment
): RoutingIssue[] {
  const references = assignment.role === "referenceVideos";
  const label = references ? "Reference video" : "Source video";
  const constraints = references
    ? operation.constraints.referenceVideos
    : operation.constraints.sourceVideo;
  if (!constraints) {
    return [];
  }
  const scopes = [
    constraints.provider,
    constraints.host,
    constraints.application,
  ];
  const facts = request.connections
    .find((connection) => connection.inputKey === assignment.connectionKey)
    ?.values.find(
      (value) => value.valueKey === assignment.valueKey
    )?.videoFacts;
  const issue = (message: string): RoutingIssue => ({
    code: "media_invalid",
    inputKeys: [assignment.inputKey],
    message,
  });
  if (!facts) {
    return scopes.some(
      (scope) =>
        scope?.mimeTypes?.kind === "known" ||
        scope?.maxBytes?.kind === "known" ||
        scope?.maxDurationMs?.kind === "known" ||
        scope?.higherResolutionTargets !== undefined
    )
      ? [
          issue(
            "Input video facts are unavailable for the operation’s required checks."
          ),
        ]
      : [];
  }
  const issues: RoutingIssue[] = [];
  for (const scope of scopes) {
    if (scope?.higherResolutionTargets) {
      const { width, height } = facts;
      const target = request.settings.find(
        (setting) => setting.key === "targetResolution"
      )?.value;
      if (!(isPositiveInteger(width) && isPositiveInteger(height))) {
        issues.push(issue(`${label} dimensions could not be read.`));
      } else if (
        typeof target === "string" &&
        !(scope.higherResolutionTargets[target] > Math.min(width, height))
      ) {
        issues.push({
          code: "setting_invalid",
          inputKeys: [assignment.inputKey],
          message: `Choose a target resolution higher than the ${width} × ${height} source.`,
        });
      }
    }
    if (scope?.maxDurationMs?.kind === "known") {
      const duration = facts.durationMs;
      if (
        duration === undefined ||
        !Number.isFinite(duration) ||
        duration <= 0
      ) {
        issues.push(issue(`${label} duration could not be read.`));
      } else if (duration > scope.maxDurationMs.value) {
        issues.push(
          issue(
            `${label} is ${duration / 1000} s. The maximum is ${scope.maxDurationMs.value / 1000} s.`
          )
        );
      }
    }
    if (
      scope?.mimeTypes?.kind === "known" &&
      !scope.mimeTypes.value.includes(facts.mime)
    ) {
      issues.push(
        issue(
          `${label} must be ${scope.mimeTypes.value.join(", ")}; this one is ${facts.mime}.`
        )
      );
    }
    if (
      scope?.maxBytes?.kind === "known" &&
      facts.bytes > scope.maxBytes.value
    ) {
      issues.push(
        issue(
          `${label} is ${formatMegabytes(facts.bytes, "up")}; this operation takes up to ${formatMegabytes(scope.maxBytes.value, "down")}.`
        )
      );
    }
  }
  return issues;
}
