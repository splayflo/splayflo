import type { Blob } from "node:buffer";
import { MAX_STORED_MEDIA_BYTES } from "@splayflo/wire";
import { isArray } from "@/types/typeguards";
import {
  type GlbAccessor,
  type GlbRange,
  readGlbAccessor,
  readGlbAccessorValues,
  readGlbSparseIndices,
} from "./meshGlbAccessors";
import {
  gltfAt,
  gltfIndex,
  gltfObject,
  gltfObjects,
  readGltfDataUri,
} from "./meshGlbRanges";
import { readStagedGlb } from "./readStagedGlb";

// Muse uses a plain GLTFLoader, with no Draco, Meshopt, or KTX2 services.
const requiredExtensions = new Set([
  "EXT_materials_bump",
  "EXT_mesh_gpu_instancing",
  "EXT_texture_avif",
  "EXT_texture_webp",
  "KHR_lights_punctual",
  "KHR_materials_anisotropy",
  "KHR_materials_clearcoat",
  "KHR_materials_dispersion",
  "KHR_materials_emissive_strength",
  "KHR_materials_ior",
  "KHR_materials_iridescence",
  "KHR_materials_sheen",
  "KHR_materials_specular",
  "KHR_materials_transmission",
  "KHR_materials_unlit",
  "KHR_materials_volume",
  "KHR_mesh_quantization",
  "KHR_texture_transform",
]);
const rasterTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const materialTextures = [
  "baseColorTexture",
  "metallicRoughnessTexture",
  "normalTexture",
  "occlusionTexture",
  "emissiveTexture",
  "clearcoatTexture",
  "clearcoatRoughnessTexture",
  "clearcoatNormalTexture",
  "sheenColorTexture",
  "sheenRoughnessTexture",
  "specularTexture",
  "specularColorTexture",
  "transmissionTexture",
  "thicknessTexture",
  "iridescenceTexture",
  "iridescenceThicknessTexture",
  "anisotropyTexture",
  "bumpTexture",
];
function hasNondegenerateTriangle(
  position: (index: number, axis: number) => number,
  indexAt: (index: number) => number,
  count: number,
  mode: number
): boolean {
  const step = mode === 4 ? 3 : 1;
  for (let first = 0; first + 2 < count; first += step) {
    const a = indexAt(mode === 6 ? 0 : first);
    const b = indexAt(first + 1);
    const c = indexAt(first + 2);
    const x = position(b, 0) - position(a, 0);
    const y = position(b, 1) - position(a, 1);
    const z = position(b, 2) - position(a, 2);
    const u = position(c, 0) - position(a, 0);
    const v = position(c, 1) - position(a, 1);
    const w = position(c, 2) - position(a, 2);
    if (y * w !== z * v || z * u !== x * w || x * v !== y * u) {
      return true;
    }
  }
  return false;
}

/** Validate the paths the loader traverses without retaining or encoding a second GLB. */
export async function validateMeshyGlb(
  file: Blob,
  textured: boolean,
  signal?: AbortSignal
): Promise<boolean> {
  const staged = await readStagedGlb(file, signal);
  if (!staged) {
    return false;
  }
  const { root, binAt } = staged;
  const required = root.extensionsRequired ?? [];
  if (
    !isArray(required) ||
    !required.every(
      (name) => typeof name === "string" && requiredExtensions.has(name)
    )
  ) {
    return false;
  }
  const buffers = gltfObjects(root.buffers);
  const bufferViews = gltfObjects(root.bufferViews);
  const accessors = gltfObjects(root.accessors);
  const images = gltfObjects(root.images);
  const textures = gltfObjects(root.textures);
  const samplers = gltfObjects(root.samplers);
  const materials = gltfObjects(root.materials);
  const scenes = gltfObjects(root.scenes);
  const nodes = gltfObjects(root.nodes);
  const meshes = gltfObjects(root.meshes);
  if (
    !(
      buffers &&
      bufferViews &&
      accessors &&
      images &&
      textures &&
      samplers &&
      materials &&
      scenes &&
      nodes &&
      meshes
    )
  ) {
    return false;
  }
  const storedBuffers = new Map<number, Uint8Array>();
  for (const [index, buffer] of buffers.entries()) {
    if (buffer.uri === undefined) {
      continue;
    }
    const decoded = readGltfDataUri(
      buffer.uri,
      ["application/octet-stream", "application/gltf-buffer"],
      MAX_STORED_MEDIA_BYTES
    );
    if (!decoded || decoded.bytes.length !== buffer.byteLength) {
      return false;
    }
    storedBuffers.set(index, decoded.bytes);
  }
  function rangeOf(index: unknown): GlbRange | undefined {
    const view = gltfAt(bufferViews ?? [], index);
    if (!view) {
      return;
    }
    const {
      buffer,
      byteOffset = 0,
      byteLength: length,
      byteStride: stride,
    } = view;
    if (
      gltfIndex(buffer) &&
      gltfIndex(byteOffset) &&
      gltfIndex(length) &&
      (stride === undefined ||
        (gltfIndex(stride) && stride >= 4 && stride <= 252 && stride % 4 === 0))
    ) {
      return { buffer, offset: byteOffset, length, stride };
    }
  }
  async function bytesOf(range: GlbRange) {
    signal?.throwIfAborted();
    const local = storedBuffers.get(range.buffer);
    return local
      ? local.subarray(range.offset, range.offset + range.length)
      : new Uint8Array(
          await file
            .slice(binAt + range.offset, binAt + range.offset + range.length)
            .arrayBuffer()
        );
  }
  const parsedAccessors = new Map<number, GlbAccessor>();
  let sparseBytes = 0;
  function accessorOf(index: unknown): GlbAccessor | undefined {
    if (!gltfIndex(index)) {
      return;
    }
    const cached = parsedAccessors.get(index);
    if (cached) {
      return cached;
    }
    const accessor = readGlbAccessor(
      gltfAt(accessors ?? [], index),
      rangeOf,
      (viewIndex) =>
        gltfAt(bufferViews ?? [], viewIndex)?.target === undefined
          ? rangeOf(viewIndex)
          : undefined
    );
    if (!accessor) {
      return;
    }
    if (accessor.sparse) {
      const denseBytes = accessor.count * accessor.packed;
      if (denseBytes > MAX_STORED_MEDIA_BYTES - sparseBytes) {
        return;
      }
      sparseBytes += denseBytes;
    }
    parsedAccessors.set(index, accessor);
    return accessor;
  }
  // Reject every external image dependency, even if a particular scene does not use it.
  for (const image of images) {
    if (image.uri !== undefined) {
      if (
        image.bufferView !== undefined ||
        !readGltfDataUri(image.uri, rasterTypes, MAX_STORED_MEDIA_BYTES)
      ) {
        return false;
      }
    } else if (
      typeof image.mimeType !== "string" ||
      !rasterTypes.includes(image.mimeType) ||
      !rangeOf(image.bufferView)
    ) {
      return false;
    }
  }
  const decodedImages = new Map<number, boolean>();
  async function validImage(index: number) {
    const prior = decodedImages.get(index);
    if (prior !== undefined) {
      return prior;
    }
    const image = images?.[index];
    const range = rangeOf(image?.bufferView);
    const data = range
      ? { bytes: await bytesOf(range), type: image?.mimeType }
      : readGltfDataUri(image?.uri, rasterTypes, MAX_STORED_MEDIA_BYTES);
    let valid = false;
    if (data) {
      try {
        const raster = new Bun.Image(data.bytes, { autoOrient: false });
        const metadata = await raster.metadata();
        if (data.type === `image/${metadata.format}`) {
          await raster.png({ compressionLevel: 1 }).toBuffer();
          valid = raster.width > 0 && raster.height > 0;
        }
      } catch {
        // A declared picture type and bytes are insufficient on their own.
      }
    }
    decodedImages.set(index, valid);
    return valid;
  }
  function sceneMeshes(
    scene: Record<string, unknown>,
    used: Set<number>
  ): boolean {
    const roots = scene.nodes ?? [];
    if (!isArray(roots)) {
      return false;
    }
    const pending = [...roots];
    const seen = new Set<number>();
    while (pending.length > 0) {
      const index = pending.pop();
      const node = gltfAt(nodes ?? [], index);
      if (!node || !gltfIndex(index) || seen.has(index)) {
        return false;
      }
      seen.add(index);
      if (node.mesh !== undefined) {
        if (!gltfIndex(node.mesh) || !meshes?.[node.mesh]) {
          return false;
        }
        used.add(node.mesh);
      }
      const children = node.children ?? [];
      if (!isArray(children)) {
        return false;
      }
      for (const child of children) {
        pending.push(child);
      }
    }
    return true;
  }
  const selected = root.scene ?? 0;
  if (!gltfAt(scenes, selected)) {
    return false;
  }
  const selectedMeshes = new Set<number>();
  const allMeshes = new Set<number>();
  for (const [index, scene] of scenes.entries()) {
    const used = index === selected ? selectedMeshes : allMeshes;
    if (!sceneMeshes(scene, used)) {
      return false;
    }
  }
  for (const mesh of selectedMeshes) {
    allMeshes.add(mesh);
  }
  let hasTriangles = false;
  let hasBaseColor = false;
  for (const meshIndex of allMeshes) {
    const primitives = gltfObjects(meshes[meshIndex]?.primitives);
    if (!primitives?.length) {
      return false;
    }
    for (const primitive of primitives) {
      const attributes = gltfObject(primitive.attributes);
      const position = accessorOf(attributes?.POSITION);
      if (!attributes || position?.type !== "VEC3") {
        return false;
      }
      for (const [semantic, index] of Object.entries(attributes)) {
        const accessor = accessorOf(index);
        if (
          accessor?.count !== position.count ||
          (semantic !== "POSITION" &&
            accessor.sparse &&
            !(await readGlbSparseIndices(
              accessor.sparse,
              accessor.count,
              bytesOf
            )))
        ) {
          return false;
        }
      }
      const largestIndex = position.count;
      const indices = accessorOf(primitive.indices);
      let indexAt = (index: number) => index;
      if (primitive.indices !== undefined) {
        if (
          indices?.type !== "SCALAR" ||
          ![5121, 5123, 5125].includes(indices.component)
        ) {
          return false;
        }
        const read = await readGlbAccessorValues(indices, bytesOf);
        if (!read) {
          return false;
        }
        indexAt = (index) => read(index, 0);
        for (let index = 0; index < indices.count; index++) {
          if (indexAt(index) >= largestIndex) {
            return false;
          }
        }
      }
      const mode = primitive.mode ?? 4;
      if (!gltfIndex(mode) || mode > 6) {
        return false;
      }
      const count = indices?.count ?? position.count;
      const triangles =
        count >= 3 &&
        ((mode === 4 && count % 3 === 0) || mode === 5 || mode === 6);
      const positionAt = await readGlbAccessorValues(position, bytesOf);
      if (!positionAt) {
        return false;
      }
      for (let vertex = 0; vertex < position.count; vertex++) {
        if (
          ![0, 1, 2].every((axis) => Number.isFinite(positionAt(vertex, axis)))
        ) {
          return false;
        }
      }
      const selectedTriangle =
        triangles &&
        selectedMeshes.has(meshIndex) &&
        hasNondegenerateTriangle(positionAt, indexAt, count, mode);
      hasTriangles ||= selectedTriangle;
      if (primitive.material === undefined) {
        continue;
      }
      const material = gltfAt(materials, primitive.material);
      if (!material) {
        return false;
      }
      const pbr = gltfObject(material.pbrMetallicRoughness);
      const extensions = gltfObject(material.extensions);
      const maps = [
        material,
        pbr,
        ...Object.values(extensions ?? {}).map(gltfObject),
      ];
      for (const owner of maps) {
        for (const key of materialTextures) {
          if (owner?.[key] === undefined) {
            continue;
          }
          const ref = gltfObject(owner[key]);
          const texture = gltfAt(textures, ref?.index);
          if (
            !texture ||
            (texture.sampler !== undefined &&
              !gltfAt(samplers, texture.sampler))
          ) {
            return false;
          }
          const textureExtensions = gltfObject(texture.extensions);
          const webp = gltfObject(textureExtensions?.EXT_texture_webp)?.source;
          const avif = gltfObject(textureExtensions?.EXT_texture_avif)?.source;
          const sources = [texture.source, webp, avif].filter(
            (source) => source !== undefined
          );
          if (sources.length === 0) {
            return false;
          }
          for (const source of sources) {
            if (!gltfIndex(source) || !(await validImage(source))) {
              return false;
            }
          }
          const transform = gltfObject(
            gltfObject(ref?.extensions)?.KHR_texture_transform
          );
          const channel = transform?.texCoord ?? ref?.texCoord ?? 0;
          const uv = accessorOf(
            gltfIndex(channel) ? attributes[`TEXCOORD_${channel}`] : undefined
          );
          if (uv?.type !== "VEC2" || uv.count !== position.count) {
            return false;
          }
          const uvAt = await readGlbAccessorValues(uv, bytesOf);
          if (!uvAt) {
            return false;
          }
          for (let index = 0; index < uv.count; index++) {
            if (
              !(
                Number.isFinite(uvAt(index, 0)) &&
                Number.isFinite(uvAt(index, 1))
              )
            ) {
              return false;
            }
          }
          hasBaseColor ||=
            selectedTriangle && owner === pbr && key === "baseColorTexture";
        }
      }
    }
  }
  return hasTriangles && (!textured || hasBaseColor);
}
