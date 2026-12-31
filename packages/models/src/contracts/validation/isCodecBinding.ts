import {
  IMAGE_ROLES,
  SUPPORTED_CODEC_VERSIONS,
} from "@splayflo/models/contracts/constants";
import type { CodecBinding } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isStringSet } from "./isStringSet";
export function isCodecBinding(value: unknown): value is CodecBinding {
  if (
    !isClosedRecord(value, [
      "codec",
      "version",
      "endpointId",
      "roleFields",
      "settingFields",
      "conversions",
      "durationFormat",
      "outputCountField",
      "referenceFormat",
      "guidanceFields",
      "apiPath",
      "jpegValue",
      "engine",
    ])
  ) {
    return false;
  }
  if (
    !Object.entries(SUPPORTED_CODEC_VERSIONS).some(
      ([id, versions]) =>
        id === value.codec &&
        versions.some((version) => version === value.version)
    )
  ) {
    return false;
  }
  if (
    !(
      isClosedRecord(
        value.settingFields,
        Object.keys(
          typeof value.settingFields === "object" &&
            value.settingFields !== null
            ? value.settingFields
            : {}
        )
      ) &&
      Object.values(value.settingFields).every(
        (field) =>
          typeof field === "string" && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field)
      )
    ) ||
    new Set(Object.values(value.settingFields)).size !==
      Object.keys(value.settingFields).length
  ) {
    return false;
  }
  if (
    !Array.isArray(value.conversions) ||
    new Set(
      value.conversions.map((item) =>
        typeof item === "object" && item !== null
          ? Reflect.get(item, "id")
          : undefined
      )
    ).size !== value.conversions.length ||
    !value.conversions.every(
      (conversion: unknown) =>
        isClosedRecord(conversion, ["id", "version", "roles"]) &&
        conversion.id === "webp-to-png" &&
        conversion.version === 1 &&
        isStringSet(conversion.roles) &&
        conversion.roles.length > 0 &&
        conversion.roles.every((role) =>
          IMAGE_ROLES.some((known) => known === role)
        )
    )
  ) {
    return false;
  }
  if (value.codec === "kie-image-json") {
    return (
      isClosedRecord(value, [
        "codec",
        "version",
        "endpointId",
        "roleFields",
        "settingFields",
        "conversions",
        "jpegValue",
      ]) &&
      value.conversions.length === 0 &&
      isClosedRecord(value.roleFields, ["prompt", "references"]) &&
      value.roleFields.prompt === "prompt" &&
      (value.endpointId === "nano-banana-2-1"
        ? value.jpegValue === "jpg" &&
          (value.roleFields.references === undefined ||
            value.roleFields.references === "image_input")
        : value.jpegValue === "jpeg" &&
          ((value.endpointId === "minimax-h3/text-to-image" &&
            value.roleFields.references === undefined) ||
            (value.endpointId === "minimax-h3/image-edit" &&
              value.roleFields.references === "image_urls"))) &&
      Object.values(value.settingFields).every(
        (field) =>
          field !== "prompt" &&
          field !== "image_input" &&
          field !== "image_urls"
      )
    );
  }
  if (value.codec === "kie-suno-audio-json") {
    const fields = value.settingFields;
    return (
      isClosedRecord(value, [
        "codec",
        "version",
        "endpointId",
        "roleFields",
        "settingFields",
        "conversions",
        "engine",
      ]) &&
      value.engine === "V6" &&
      value.conversions.length === 0 &&
      isClosedRecord(value.roleFields, ["prompt"]) &&
      (value.endpointId === "ai-music-api/generate"
        ? value.roleFields.prompt === "style" &&
          isClosedRecord(fields, [
            "title",
            "instrumental",
            "lyrics",
            "duration",
          ]) &&
          fields.title === "title" &&
          fields.instrumental === "instrumental" &&
          fields.lyrics === "lyrics" &&
          fields.duration === "duration"
        : value.endpointId === "ai-music-api/sounds" &&
          value.roleFields.prompt === "prompt" &&
          isClosedRecord(fields, ["loop"]) &&
          fields.loop === "sound_loop")
    );
  }
  if (value.codec === "kie-video-json") {
    return (
      isClosedRecord(value, [
        "codec",
        "version",
        "endpointId",
        "roleFields",
        "settingFields",
        "conversions",
      ]) &&
      value.endpointId === "grok-imagine-video-1-5-preview" &&
      value.conversions.length === 0 &&
      isClosedRecord(value.roleFields, [
        "prompt",
        "references",
        "firstFrame",
        "lastFrame",
      ]) &&
      value.roleFields.prompt === "prompt" &&
      (value.roleFields.references === undefined ||
        value.roleFields.references === "image_urls") &&
      (value.roleFields.firstFrame === undefined ||
        value.roleFields.firstFrame === "first_frame_url") &&
      (value.roleFields.lastFrame === undefined ||
        value.roleFields.lastFrame === "last_frame_url") &&
      Object.entries(value.settingFields).every(
        ([key, field]) =>
          (key === "aspectRatio" && field === "aspect_ratio") ||
          (key === "duration" && field === "duration") ||
          (key === "resolution" && field === "resolution")
      )
    );
  }
  if (value.codec === "fal-json") {
    return (
      isClosedRecord(value, [
        "codec",
        "version",
        "endpointId",
        "roleFields",
        "settingFields",
        "conversions",
        "durationFormat",
        "outputCountField",
        "referenceFormat",
        "guidanceFields",
      ]) &&
      (value.guidanceFields === undefined ||
        (isClosedRecord(value.guidanceFields, ["points", "boxes"]) &&
          value.guidanceFields.points === "point_prompts" &&
          value.guidanceFields.boxes === "box_prompts")) &&
      typeof value.endpointId === "string" &&
      value.endpointId.trim().length > 0 &&
      isClosedRecord(value.roleFields, [
        ...IMAGE_ROLES,
        "sourceVideo",
        "referenceVideos",
        "cameraPath",
        "prompt",
        "context",
      ]) &&
      Object.values(value.roleFields).every(
        (field) =>
          typeof field === "string" && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field)
      ) &&
      new Set(Object.values(value.roleFields)).size ===
        Object.keys(value.roleFields).length &&
      (value.referenceFormat === undefined ||
        (value.referenceFormat === "named" &&
          typeof value.roleFields.references === "string")) &&
      (value.durationFormat === undefined ||
        ["integer", "string", "seconds"].includes(
          String(value.durationFormat)
        )) &&
      (value.outputCountField === undefined ||
        value.outputCountField === "num_images")
    );
  }
  return value.codec === "openrouter-image-json"
    ? isClosedRecord(value, [
        "codec",
        "version",
        "settingFields",
        "conversions",
        "apiPath",
      ]) && value.apiPath === "/api/v1/images"
    : isClosedRecord(value, [
        "codec",
        "version",
        "settingFields",
        "conversions",
      ]);
}
