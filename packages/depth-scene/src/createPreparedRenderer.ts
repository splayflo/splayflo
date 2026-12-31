import { buildDepthMesh } from "./buildDepthMesh";
import { DEPTH_QUALITY } from "./constants";
import { depthOffsetAmount } from "./depthOffsetAmount";
import { extendForegroundDepth } from "./extendForegroundDepth";
import { mergePreparedLayers } from "./mergePreparedLayers";
import {
  BACKGROUND_FRAGMENT,
  BACKGROUND_VERTEX,
  PREPARED_FRAGMENT,
  PREPARED_VERTEX,
} from "./meshShaders";
import { prepareDepthLayers } from "./prepareDepthLayers";
import type { DepthRenderer } from "./types";
export type PreparedDepthInput = {
  background: HTMLImageElement;
  source: HTMLImageElement;
  layers: {
    image: HTMLImageElement;
    depth: Float32Array;
    step: number;
    maskTriangles: boolean;
    surfaceId?: string;
  }[];
  backgroundDepth: Float32Array;
};
/** Pixel-level room intersections and source object planes share one camera and depth buffer. */
export function createPreparedRenderer(
  canvas: HTMLCanvasElement,
  input: PreparedDepthInput,
  options: { crop: number; maximumDisplacement: number }
): DepthRenderer {
  const width = input.background.naturalWidth;
  const height = input.background.naturalHeight;
  if (
    !(Number.isSafeInteger(width) && Number.isSafeInteger(height)) ||
    width < 2 ||
    height < 2 ||
    input.source.naturalWidth !== width ||
    input.source.naturalHeight !== height ||
    input.backgroundDepth.length !== width * height ||
    input.layers.some(
      (layer) =>
        layer.image.naturalWidth !== width ||
        layer.image.naturalHeight !== height ||
        layer.depth.length !== width * height
    ) ||
    !Number.isFinite(options.crop) ||
    options.crop <= 0 ||
    options.crop > 1 ||
    !Number.isFinite(options.maximumDisplacement) ||
    options.maximumDisplacement < 0
  ) {
    throw new Error("Prepared scene registration or dimensions differ");
  }
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) {
    throw new Error("WebGL is required for prepared depth");
  }
  if (!gl.getExtension("EXT_frag_depth")) {
    throw new Error(
      "Fragment depth is required for coherent prepared occlusion"
    );
  }
  const textures: WebGLTexture[] = [],
    buffers: WebGLBuffer[] = [],
    shaders: WebGLShader[] = [],
    programs: WebGLProgram[] = [];

  let disposed = false;
  const release = () => {
    if (disposed) {
      return;
    }
    disposed = true;
    for (const texture of textures) {
      gl.deleteTexture(texture);
    }
    for (const buffer of buffers) {
      gl.deleteBuffer(buffer);
    }
    for (const shader of shaders) {
      gl.deleteShader(shader);
    }
    for (const program of programs) {
      gl.deleteProgram(program);
    }
    textures.length = 0;
    buffers.length = 0;
    shaders.length = 0;
    programs.length = 0;
  };
  try {
    const textureLimit: unknown = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const unitLimit: unknown = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
    if (
      typeof textureLimit !== "number" ||
      width > textureLimit ||
      height > textureLimit ||
      typeof unitLimit !== "number" ||
      4 + input.layers.length > unitLimit
    ) {
      throw new Error("Prepared scene exceeds the browser GPU limits");
    }
    const read = document.createElement("canvas");
    read.width = width;
    read.height = height;
    const context = read.getContext("2d", { willReadFrequently: true });
    if (!context) {
      throw new Error("Canvas reader unavailable");
    }
    context.drawImage(input.background, 0, 0);
    const colors = context.getImageData(0, 0, width, height).data;
    // Foreground and background are already registered during preparation.
    // Filtering only the background again would change their shared occlusion depths.
    const backgroundDepth = input.backgroundDepth;
    const scalarPixels = new Uint8Array(width * height * 4);
    for (let i = 0; i < backgroundDepth.length; i++) {
      scalarPixels.fill(
        Math.round((backgroundDepth[i] ?? 1) * 255),
        i * 4,
        i * 4 + 3
      );
    }
    const half = document.createElement("canvas");
    half.width = Math.round(width / 2);
    half.height = Math.round(height / 2);
    const halfContext = half.getContext("2d", { willReadFrequently: true });
    if (!halfContext) {
      throw new Error("Layer reader unavailable");
    }
    halfContext.drawImage(input.background, 0, 0, half.width, half.height);
    const halfColors = halfContext.getImageData(
      0,
      0,
      half.width,
      half.height
    ).data;
    const halfDepth = new Float32Array(half.width * half.height);
    for (let y = 0; y < half.height; y++) {
      for (let x = 0; x < half.width; x++) {
        halfDepth[y * half.width + x] =
          backgroundDepth[
            Math.min(height - 1, y * 2) * width + Math.min(width - 1, x * 2)
          ] ?? 1;
      }
    }
    const extended = prepareDepthLayers(
      halfColors,
      halfDepth,
      half.width,
      half.height,
      options.maximumDisplacement
    );
    context.clearRect(0, 0, width, height);
    context.drawImage(input.source, 0, 0);
    const sourceColors = context.getImageData(0, 0, width, height).data;
    const pixelsForLayers = input.layers.map((layer) => {
      context.clearRect(0, 0, width, height);
      context.drawImage(layer.image, 0, 0);
      const pixels = context.getImageData(0, 0, width, height).data;
      for (let i = 0; i < width * height; i++) {
        // Selected source coverage belongs to the foreground, not a second room surface.
        scalarPixels[i * 4 + 3] = Math.max(
          scalarPixels[i * 4 + 3] ?? 0,
          pixels[i * 4 + 3] ?? 0
        );
      }
      return { ...layer, pixels };
    });
    const layers = mergePreparedLayers(pixelsForLayers).flatMap((layer) => {
      const pixels = layer.pixels;
      const alpha = new Uint8Array(width * height);
      let x0 = width,
        y0 = height,
        x1 = -1,
        y1 = -1;
      for (let i = 0; i < alpha.length; i++) {
        const opacity = pixels[i * 4 + 3] ?? 0;
        alpha[i] = opacity;
        if (opacity) {
          const x = i % width,
            y = Math.floor(i / width);
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
        for (let channel = 0; channel < 3; channel++) {
          pixels[i * 4 + channel] = Math.round(
            ((pixels[i * 4 + channel] ?? 0) * opacity) / 255
          );
        }
      }
      if (x1 < 0) {
        return [];
      }
      const bounds = {
        x: Math.max(0, x0 - 1),
        y: Math.max(0, y0 - 1),
        width: Math.min(width - 1, x1 + 1) - Math.max(0, x0 - 1) + 1,
        height: Math.min(height - 1, y1 + 1) - Math.max(0, y0 - 1) + 1,
      };
      let step = 1;
      while (
        (Math.ceil((bounds.width - 1) / step) + 1) *
          (Math.ceil((bounds.height - 1) / step) + 1) >
        65_535
      ) {
        step++;
      }
      return [
        {
          pixels,
          mesh: buildDepthMesh(
            width,
            height,
            extendForegroundDepth(
              alpha,
              layer.depth,
              width,
              height,
              Math.max(1, step * 2)
            ),
            step,
            layer.maskTriangles ? alpha : undefined,
            bounds
          ),
        },
      ];
    });
    for (const pair of [
      [BACKGROUND_VERTEX, BACKGROUND_FRAGMENT],
      [PREPARED_VERTEX, PREPARED_FRAGMENT],
    ]) {
      const program = gl.createProgram();
      if (!program) {
        throw new Error("Prepared GPU program failed");
      }
      programs.push(program);
      for (const [type, code] of [
        [gl.VERTEX_SHADER, pair[0]],
        [gl.FRAGMENT_SHADER, pair[1]],
      ]) {
        if (typeof type !== "number" || typeof code !== "string") {
          throw new Error("Missing shader source");
        }
        const shader = gl.createShader(type);
        if (!shader) {
          throw new Error("Prepared GPU shader failed");
        }
        shaders.push(shader);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          throw new Error(
            gl.getShaderInfoLog(shader) ?? "Prepared shader failed"
          );
        }
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(
          gl.getProgramInfoLog(program) ?? "Prepared program failed"
        );
      }
    }
    const [backgroundProgram, foregroundProgram] = programs;
    if (!(backgroundProgram && foregroundProgram)) {
      throw new Error("Prepared programs unavailable");
    }
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    for (const item of [
      { pixels: colors, width, height, filter: gl.LINEAR },
      { pixels: scalarPixels, width, height, filter: gl.NEAREST },
      {
        pixels: extended,
        width: half.width,
        height: half.height,
        filter: gl.LINEAR,
      },
      { pixels: sourceColors, width, height, filter: gl.LINEAR },
      ...layers.map((layer) => ({
        pixels: layer.pixels,
        width,
        height,
        filter: gl.LINEAR,
      })),
    ]) {
      const texture = gl.createTexture();
      if (!texture) {
        throw new Error("Prepared GPU texture failed");
      }
      textures.push(texture);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, item.filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, item.filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        item.width,
        item.height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        item.pixels
      );
    }
    const quad = gl.createBuffer();
    if (!quad) {
      throw new Error("Prepared GPU buffer failed");
    }
    buffers.push(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const surfaces = layers.map((layer, index) => {
      const vertex = gl.createBuffer();
      if (!vertex) {
        throw new Error("Prepared GPU object buffer failed");
      }
      buffers.push(vertex);
      const elements = gl.createBuffer();
      if (!elements) {
        throw new Error("Prepared GPU object buffer failed");
      }
      buffers.push(elements);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertex);
      gl.bufferData(gl.ARRAY_BUFFER, layer.mesh.vertices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
      gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        layer.mesh.indices,
        gl.STATIC_DRAW
      );
      return {
        vertex,
        elements,
        unit: index + 4,
        count: layer.mesh.indices.length,
      };
    });
    gl.useProgram(backgroundProgram);
    gl.uniform1i(gl.getUniformLocation(backgroundProgram, "uImage"), 0);
    gl.uniform1i(gl.getUniformLocation(backgroundProgram, "uSource"), 3);
    gl.uniform1i(gl.getUniformLocation(backgroundProgram, "uDepth"), 1);
    gl.uniform1i(gl.getUniformLocation(backgroundProgram, "uBackground"), 2);
    gl.uniform1f(
      gl.getUniformLocation(backgroundProgram, "uCrop"),
      options.crop
    );
    gl.uniform2f(
      gl.getUniformLocation(backgroundProgram, "uTexel"),
      1 / width,
      1 / height
    );
    const offset = gl.getUniformLocation(backgroundProgram, "uOffset");
    const samples = gl.getUniformLocation(backgroundProgram, "uSamples");
    gl.useProgram(foregroundProgram);
    gl.uniform1i(gl.getUniformLocation(foregroundProgram, "uImage"), 4);
    gl.uniform1f(
      gl.getUniformLocation(foregroundProgram, "uCrop"),
      options.crop
    );
    const camera = gl.getUniformLocation(foregroundProgram, "uCamera");
    const backgroundPosition = gl.getAttribLocation(
      backgroundProgram,
      "aPosition"
    );
    const foregroundPosition = gl.getAttribLocation(
      foregroundProgram,
      "aPosition"
    );
    const foregroundUv = gl.getAttribLocation(foregroundProgram, "aUv");
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return {
      draw(x, y, strength, output) {
        if (disposed || gl.isContextLost()) {
          return;
        }
        const w = output?.width ?? width,
          h = output?.height ?? height;
        if (canvas.width !== w) {
          canvas.width = w;
        }
        if (canvas.height !== h) {
          canvas.height = h;
        }
        const amount = Math.min(
          depthOffsetAmount(strength),
          options.maximumDisplacement
        );
        const shiftX = Math.max(-1, Math.min(1, x)) * amount;
        const shiftY = Math.max(-1, Math.min(1, y)) * amount;
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT + gl.DEPTH_BUFFER_BIT);
        for (const [unit, texture] of textures.entries()) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, texture);
        }
        gl.useProgram(backgroundProgram);
        gl.uniform2f(offset, shiftX, shiftY);
        gl.uniform1f(
          samples,
          Math.min(
            DEPTH_QUALITY.maximumSamples,
            Math.max(
              DEPTH_QUALITY.minimumSamples,
              Math.ceil(
                Math.hypot(shiftX * width, shiftY * height) *
                  DEPTH_QUALITY.samplesPerPixel
              )
            )
          )
        );
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.enableVertexAttribArray(backgroundPosition);
        gl.vertexAttribPointer(backgroundPosition, 2, gl.FLOAT, false, 0, 0);
        // The object UV attribute is unused by the room shader; disable its stale
        // mesh pointer before a six-vertex full-screen draw.
        if (foregroundUv !== backgroundPosition) {
          gl.disableVertexAttribArray(foregroundUv);
        }
        if (foregroundPosition !== backgroundPosition) {
          gl.disableVertexAttribArray(foregroundPosition);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        // A neutral view is the original photograph, an independent appearance oracle.
        if (shiftX * shiftX + shiftY * shiftY < 0.000_000_001) {
          return;
        }
        gl.useProgram(foregroundProgram);
        gl.uniform2f(camera, -shiftX * 2, shiftY * 2);
        for (const surface of surfaces) {
          gl.uniform1i(
            gl.getUniformLocation(foregroundProgram, "uImage"),
            surface.unit
          );
          gl.bindBuffer(gl.ARRAY_BUFFER, surface.vertex);
          gl.enableVertexAttribArray(foregroundPosition);
          gl.vertexAttribPointer(foregroundPosition, 3, gl.FLOAT, false, 20, 0);
          gl.enableVertexAttribArray(foregroundUv);
          gl.vertexAttribPointer(foregroundUv, 2, gl.FLOAT, false, 20, 12);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, surface.elements);
          gl.drawElements(gl.TRIANGLES, surface.count, gl.UNSIGNED_SHORT, 0);
        }
      },
      dispose: release,
    };
  } catch (error) {
    release();
    throw error;
  }
}
