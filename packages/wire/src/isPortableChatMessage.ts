function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isCount(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isSource(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNonEmptyString(value.nodeId) &&
    typeof value.handle === "string"
  );
}

function isAttachment(value: unknown): boolean {
  if (!(isRecord(value) && isSource(value.source))) {
    return false;
  }
  if (typeof value.label !== "string") {
    return false;
  }
  if (value.kind === "removed") {
    return true;
  }
  if (!isNonEmptyString(value.contentKey)) {
    return false;
  }
  if (value.kind === "text") {
    return typeof value.text === "string";
  }
  return (
    value.kind === "image" &&
    isRecord(value.media) &&
    value.media.kind === "image" &&
    typeof value.media.assetId === "string" &&
    typeof value.media.mime === "string" &&
    typeof value.media.size === "number" &&
    typeof value.media.name === "string" &&
    typeof value.media.width === "number" &&
    typeof value.media.height === "number"
  );
}

function isRequestFacts(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNonEmptyString(value.modelRef) &&
    isNonEmptyString(value.operationId) &&
    isCount(value.startedAt) &&
    typeof value.cacheKey === "string" &&
    (value.caching === "implicit" || value.caching === "explicit-1h")
  );
}

const USAGE_FIELDS = [
  "inputTokens",
  "outputTokens",
  "cacheReadTokens",
  "cacheWriteTokens",
] as const;

function isUsage(value: unknown): boolean {
  return (
    isRecord(value) &&
    USAGE_FIELDS.every(
      (field) => value[field] === undefined || isCount(value[field])
    )
  );
}

export function isPortableChatMessage(value: unknown): boolean {
  if (
    !(
      isRecord(value) &&
      isNonEmptyString(value.id) &&
      typeof value.number === "number" &&
      Number.isInteger(value.number) &&
      value.number > 0 &&
      isCount(value.createdAt) &&
      typeof value.text === "string"
    )
  ) {
    return false;
  }
  if (value.role === "user") {
    return (
      Array.isArray(value.attachments) && value.attachments.every(isAttachment)
    );
  }
  return (
    value.role === "assistant" &&
    isNonEmptyString(value.replyTo) &&
    (value.status === "complete" || value.status === "stopped") &&
    isRequestFacts(value.request) &&
    (value.usage === undefined || isUsage(value.usage))
  );
}
