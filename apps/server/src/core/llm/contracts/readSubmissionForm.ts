import type { SubmissionManifest } from "@splayflo/wire";
import { isRecord } from "@/types/typeguards";
import { decodeSubmissionManifest } from "./decodeSubmissionManifest";
export async function readSubmissionForm(
  request: Request
): Promise<
  | { ok: true; version: 2; manifest: SubmissionManifest; files: Blob[] }
  | { ok: true; version: 1; fields: unknown; image?: Blob; images?: Blob[] }
  | { ok: false; reason: "invalid_request"; error: string }
> {
  const invalid = {
    ok: false,
    reason: "invalid_request",
    error: "Invalid request body",
  } satisfies { ok: false; reason: "invalid_request"; error: string };
  let form: Awaited<ReturnType<Request["formData"]>>;
  let fields: unknown;
  try {
    form = await request.formData();
    const parts = form.getAll("fields");
    if (parts.length !== 1 || typeof parts[0] !== "string") {
      return invalid;
    }
    fields = JSON.parse(parts[0]);
  } catch {
    return invalid;
  }
  if (isRecord(fields) && Object.hasOwn(fields, "version")) {
    const decoded = decodeSubmissionManifest(fields);
    if (!decoded.ok) {
      return decoded;
    }
    const files: Blob[] = [];
    for (const [key, value] of form.entries()) {
      if (key === "fields") {
        continue;
      }
      if (key !== "files" || typeof value === "string") {
        return invalid;
      }
      files.push(value);
    }
    return { ok: true, version: 2, manifest: decoded.manifest, files };
  }
  if (
    [...form.keys()].some((key) => !["fields", "image", "images"].includes(key))
  ) {
    return invalid;
  }
  const image = form.getAll("image");
  const images = form.getAll("images");
  if (
    image.length > 1 ||
    image.some((value) => typeof value === "string") ||
    images.some((value) => typeof value === "string")
  ) {
    return invalid;
  }
  return {
    ok: true,
    version: 1,
    fields,
    ...(image[0] instanceof Blob ? { image: image[0] } : {}),
    ...(images.length > 0
      ? { images: images.filter((value) => value instanceof Blob) }
      : {}),
  };
}
