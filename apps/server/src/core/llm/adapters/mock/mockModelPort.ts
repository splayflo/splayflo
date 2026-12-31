import { MESHY_T25_ENDPOINT } from "@splayflo/models/contracts/models/fal/meshyT25";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { GatewayVideoPort } from "@/core/llm/video/types";
import { isRecord } from "@/types/typeguards";
import { buildMockHeavyMesh } from "./buildMockHeavyMesh";
import { mockDelayMs } from "./mockDelayMs";
import { writeMockMeshyGlb } from "./writeMockMeshyGlb";
import { writeMockGlb } from "./writeMockGlb";

const FIXTURES = join(import.meta.dir, "fixtures");
const GLB = "model/gltf-binary";
const FBX = "application/vnd.autodesk.fbx";

const cache = new Map<string, Uint8Array>();

/** A checked-in fixture, read once. */
function fixture(name: string): Uint8Array {
  let bytes = cache.get(name);
  if (bytes === undefined) {
    bytes = new Uint8Array(readFileSync(join(FIXTURES, name)));
    cache.set(name, bytes);
  }
  return bytes;
}

/**
 * Serve local 3D fixtures from the admitted fal body. SAM returns a small
 * GLB, except that `nothing` simulates no match and `heavy` builds a large
 * mesh on demand. Tripo returns the FBX for quads and the GLB for triangles.
 * Decoder and streaming behavior have separate tests.
 */
export const mockModelPort: GatewayVideoPort = {
  kind: "synchronous",
  async generate(input, signal) {
    const delay = mockDelayMs();
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    if (signal.aborted) {
      return { ok: false, certainty: "rejected", error: "Aborted" };
    }
    const body =
      input.kind === "contract" && input.accepted.encoded.kind === "fal-json"
        ? input.accepted.encoded.body
        : undefined;
    if (!isRecord(body)) {
      return {
        ok: false,
        certainty: "rejected",
        error: "A 3D model job takes a contract submission only",
      };
    }
    if (
      input.kind === "contract" &&
      input.accepted.encoded.kind === "fal-json" &&
      input.accepted.encoded.endpointId === MESHY_T25_ENDPOINT
    ) {
      return {
        ok: true,
        bytes: writeMockMeshyGlb(body.should_texture !== false),
        mediaType: GLB,
      };
    }
    if (typeof body.prompt === "string") {
      if (body.prompt === "nothing") {
        return {
          ok: false,
          certainty: "rejected",
          error: "Nothing in the picture matched the object",
        };
      }
      if (body.prompt === "heavy") {
        return {
          ok: true,
          bytes: writeMockGlb(buildMockHeavyMesh()),
          mediaType: GLB,
        };
      }
    }
    if (body.quad === true) {
      return { ok: true, bytes: fixture("tripo-p2-quad.fbx"), mediaType: FBX };
    }
    return { ok: true, bytes: fixture("model-small.glb"), mediaType: GLB };
  },
};
