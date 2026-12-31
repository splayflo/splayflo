import {
  DEPTH_FRAGMENT_SHADER,
  DEPTH_QUALITY,
  DEPTH_VERTEX_SHADER,
} from "./constants";
import { decodeDepthPixels } from "./decodeDepthPixels";
import { depthCropFor } from "./depthCropFor";
import { depthDisplacementLimit } from "./depthDisplacementLimit";
import { depthOffsetAmount } from "./depthOffsetAmount";
import { prepareDepthLayers } from "./prepareDepthLayers";
import { refineDepthEdges } from "./refineDepthEdges";
import type { DepthConvention, DepthRenderer } from "./types";
import { validateDepthDimensions } from "./validateDepthDimensions";

export function createDepthRenderer(
  canvas: HTMLCanvasElement,
  original: HTMLImageElement,
  depth: HTMLImageElement,
  convention: DepthConvention,
  options?: { maxStrength?: number; adaptiveDepth?: boolean }
): DepthRenderer {
  validateDepthDimensions(
    original.naturalWidth,
    original.naturalHeight,
    depth.naturalWidth,
    depth.naturalHeight
  );
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
  if (!gl) {
    throw new Error(
      "Depth movement is unavailable in this browser. Showing the original image."
    );
  }
  const textures: WebGLTexture[] = [];
  const shaders: WebGLShader[] = [];
  const buffers: WebGLBuffer[] = [];
  const programs: WebGLProgram[] = [];
  const dispose = () => {
    for (const texture of textures) {
      gl.deleteTexture(texture);
    }
    for (const shader of shaders) {
      gl.deleteShader(shader);
    }
    for (const buffer of buffers) {
      gl.deleteBuffer(buffer);
    }
    for (const program of programs) {
      gl.deleteProgram(program);
    }
    textures.length = 0;
    shaders.length = 0;
    buffers.length = 0;
    programs.length = 0;
  };
  try {
    const textureLimit: unknown = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (
      typeof textureLimit !== "number" ||
      Math.max(
        original.naturalWidth,
        original.naturalHeight,
        depth.naturalWidth,
        depth.naturalHeight
      ) > textureLimit
    ) {
      throw new Error(
        "The paired images exceed this browser's texture size limit."
      );
    }
    const depthCanvas = document.createElement("canvas");
    depthCanvas.width = depth.naturalWidth;
    depthCanvas.height = depth.naturalHeight;
    const context = depthCanvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      throw new Error("Could not read the depth map.");
    }
    // Decode before any filtering: blended palette RGB can imply a false depth.
    context.drawImage(depth, 0, 0);
    const pixels = decodeDepthPixels(
      context.getImageData(0, 0, depthCanvas.width, depthCanvas.height).data,
      convention
    );
    context.drawImage(original, 0, 0, depthCanvas.width, depthCanvas.height);
    const nativeDepth = new Float32Array(
      depthCanvas.width * depthCanvas.height
    );
    for (let index = 0; index < nativeDepth.length; index++) {
      nativeDepth[index] = (pixels[index * 4] ?? 0) / 255;
    }
    const refined = refineDepthEdges(
      context.getImageData(0, 0, depthCanvas.width, depthCanvas.height).data,
      nativeDepth,
      depthCanvas.width,
      depthCanvas.height
    );
    for (let index = 0; index < refined.length; index++) {
      const scalar = Math.round((refined[index] ?? 0) * 255);
      pixels.fill(scalar, index * 4, index * 4 + 3);
    }
    const layerScale = Math.min(
      1,
      DEPTH_QUALITY.layerLongSide /
        Math.max(depthCanvas.width, depthCanvas.height)
    );
    const layerCanvas = document.createElement("canvas");
    layerCanvas.width = Math.max(1, Math.round(depthCanvas.width * layerScale));
    layerCanvas.height = Math.max(
      1,
      Math.round(depthCanvas.height * layerScale)
    );
    const layerContext = layerCanvas.getContext("2d", {
      willReadFrequently: true,
    });
    if (!layerContext) {
      throw new Error("Could not prepare the scene's background");
    }
    layerContext.drawImage(
      original,
      0,
      0,
      layerCanvas.width,
      layerCanvas.height
    );
    const colors = layerContext.getImageData(
      0,
      0,
      layerCanvas.width,
      layerCanvas.height
    ).data;
    context.putImageData(
      new ImageData(
        new Uint8ClampedArray(pixels),
        depthCanvas.width,
        depthCanvas.height
      ),
      0,
      0
    );
    layerContext.imageSmoothingEnabled = false;
    layerContext.drawImage(
      depthCanvas,
      0,
      0,
      layerCanvas.width,
      layerCanvas.height
    );
    const scalar = layerContext.getImageData(
      0,
      0,
      layerCanvas.width,
      layerCanvas.height
    ).data;
    const values = new Float32Array(layerCanvas.width * layerCanvas.height);
    for (let index = 0; index < values.length; index++) {
      values[index] = (scalar[index * 4] ?? 0) / 255;
    }
    const requested = depthOffsetAmount(options?.maxStrength ?? 100);
    const limit = options?.adaptiveDepth
      ? depthDisplacementLimit(
          values,
          layerCanvas.width,
          layerCanvas.height,
          requested
        )
      : requested;
    const background = prepareDepthLayers(
      colors,
      values,
      layerCanvas.width,
      layerCanvas.height,
      requested
    );
    const program = gl.createProgram();
    const buffer = gl.createBuffer();
    if (program) {
      programs.push(program);
    }
    if (buffer) {
      buffers.push(buffer);
    }
    if (!(program && buffer)) {
      throw new Error("Could not create the depth scene.");
    }
    for (const [type, source] of [
      [gl.VERTEX_SHADER, DEPTH_VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, DEPTH_FRAGMENT_SHADER],
    ] satisfies [number, string][]) {
      const shader = gl.createShader(type);
      if (!shader) {
        throw new Error("Could not create a depth shader.");
      }
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(
          "Could not compile the depth scene shader for this browser."
        );
      }
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error("Could not initialize depth movement.");
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const position = gl.getAttribLocation(program, "aPosition");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    // Browser color conversion is disabled so scalar bytes stay scalar bytes.
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    for (let unit = 0; unit < 3; unit++) {
      const texture = gl.createTexture();
      if (!texture) {
        throw new Error("Could not create a depth texture.");
      }
      textures.push(texture);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      const filter = unit === 1 ? gl.NEAREST : gl.LINEAR;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, unit === 0);
      if (unit === 0) {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          original
        );
      } else {
        // Typed-array uploads ignore UNPACK_FLIP_Y_WEBGL; reverse row order.
        const source = unit === 1 ? pixels : background;
        const size = unit === 1 ? depthCanvas : layerCanvas;
        const flipped = new Uint8Array(source.length);
        const rowBytes = size.width * 4;
        for (let row = 0; row < size.height; row++) {
          flipped.set(
            source.subarray(row * rowBytes, (row + 1) * rowBytes),
            (size.height - row - 1) * rowBytes
          );
        }
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          size.width,
          size.height,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          flipped
        );
      }
      gl.uniform1i(
        gl.getUniformLocation(
          program,
          unit === 0 ? "uImage" : unit === 1 ? "uDepth" : "uBackground"
        ),
        unit
      );
    }
    gl.uniform1f(
      gl.getUniformLocation(program, "uCrop"),
      depthCropFor(options?.maxStrength ?? 100)
    );
    gl.uniform2f(
      gl.getUniformLocation(program, "uTexel"),
      1 / original.naturalWidth,
      1 / original.naturalHeight
    );
    const offset = gl.getUniformLocation(program, "uOffset");
    const samples = gl.getUniformLocation(program, "uSamples");
    const aspect = original.naturalWidth / original.naturalHeight;
    return {
      dispose,
      draw(x, y, strength, output) {
        if (gl.isContextLost()) {
          return;
        }
        const width =
          output?.width ??
          Math.max(
            1,
            Math.round(
              Math.min(
                canvas.getBoundingClientRect().width *
                  Math.min(window.devicePixelRatio || 1, 2),
                1024,
                1024 * aspect
              )
            )
          );
        const height =
          output?.height ?? Math.max(1, Math.round(width / aspect));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const amount = Math.min(depthOffsetAmount(strength), limit);
        const shiftX = Math.min(1, Math.max(-1, x)) * amount;
        const shiftY = -Math.min(1, Math.max(-1, y)) * amount;
        gl.viewport(0, 0, width, height);
        gl.uniform2f(offset, shiftX, shiftY);
        gl.uniform1f(
          samples,
          Math.min(
            DEPTH_QUALITY.maximumSamples,
            Math.max(
              DEPTH_QUALITY.minimumSamples,
              Math.ceil(
                Math.hypot(
                  shiftX * depthCanvas.width,
                  shiftY * depthCanvas.height
                ) * DEPTH_QUALITY.samplesPerPixel
              )
            )
          )
        );
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
