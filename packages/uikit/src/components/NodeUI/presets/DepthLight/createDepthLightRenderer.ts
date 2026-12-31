import {
  DEPTH_LIGHT_FOG_SHADER,
  DEPTH_LIGHT_FOV,
  DEPTH_LIGHT_FRAGMENT_SHADER,
  DEPTH_LIGHT_MAX_RENDER,
  DEPTH_LIGHT_SHADOW_SHADER,
  DEPTH_LIGHT_SURFACE_SMOOTHING,
  DEPTH_LIGHT_VERTEX_SHADER,
} from "./constants";
import type { DepthLightField, DepthLightSettings } from "./DepthLight.types";
import { depthAtPoint } from "./utils/depthAtPoint";
import { lightFrame } from "./utils/lightFrame";
import { smoothDepthSurface } from "./utils/smoothDepthSurface";

export type DepthLightRenderer = {
  /** Replaces the depth the scene is built from. */
  setDepth: (field: DepthLightField) => void;
  /**
   * Draws one frame and returns how long the GPU took, in milliseconds.
   * Without `output`, the canvas follows its on-screen width; a still passes
   * its own size.
   */
  draw: (
    settings: DepthLightSettings,
    output?: { width: number; height: number }
  ) => number;
  dispose: () => void;
};

export function createDepthLightRenderer(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  initial: DepthLightField
): DepthLightRenderer {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    // Keeps the last frame readable for checks and stills.
    preserveDrawingBuffer: true,
  });
  if (!gl) {
    throw new Error("Depth light needs WebGL 2, which this browser lacks.");
  }
  if (!gl.getExtension("EXT_color_buffer_float")) {
    throw new Error("Depth light needs float render targets.");
  }
  const shaders: WebGLShader[] = [];
  const programs: WebGLProgram[] = [];
  const textures: WebGLTexture[] = [];
  const buffer = gl.createBuffer();
  const framebuffer = gl.createFramebuffer();
  const dispose = () => {
    for (const texture of textures) {
      gl.deleteTexture(texture);
    }
    for (const shader of shaders) {
      gl.deleteShader(shader);
    }
    for (const program of programs) {
      gl.deleteProgram(program);
    }
    gl.deleteBuffer(buffer);
    gl.deleteFramebuffer(framebuffer);
  };

  const link = (fragment: string) => {
    const program = gl.createProgram();
    programs.push(program);
    for (const [type, source] of [
      [gl.VERTEX_SHADER, DEPTH_LIGHT_VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, fragment],
    ] satisfies [number, string][]) {
      const shader = gl.createShader(type);
      if (!shader) {
        throw new Error("Could not create a depth light shader.");
      }
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(
          `Depth light shader failed: ${gl.getShaderInfoLog(shader) ?? ""}`
        );
      }
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "aPosition");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(
        `Depth light program failed: ${gl.getProgramInfoLog(program) ?? ""}`
      );
    }
    return program;
  };

  const texture = (unit: number) => {
    const created = gl.createTexture();
    textures.push(created);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, created);
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] satisfies [number, number][]) {
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
    return created;
  };

  try {
    const fogProgram = link(DEPTH_LIGHT_FOG_SHADER);
    const shadowProgram = link(DEPTH_LIGHT_SHADOW_SHADER);
    const mainProgram = link(DEPTH_LIGHT_FRAGMENT_SHADER);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    texture(0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const depthTexture = texture(1);
    const fogTexture = texture(2);
    const shadowTexture = texture(3);
    const surfaceTexture = texture(4);
    let fogSize = { width: 0, height: 0 };
    let shadowSize = { width: 0, height: 0 };

    const upload = (
      unit: number,
      target: WebGLTexture,
      values: Float32Array,
      size: { width: number; height: number }
    ) => {
      // Rows go bottom-up to match the image's flipped upload.
      const flipped = new Float32Array(values.length);
      for (let row = 0; row < size.height; row++) {
        flipped.set(
          values.subarray(row * size.width, (row + 1) * size.width),
          (size.height - row - 1) * size.width
        );
      }
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, target);
      // R16F is filterable in WebGL 2 without extensions; 11 bits of mantissa
      // keep far finer steps than an 8-bit map.
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R16F,
        size.width,
        size.height,
        0,
        gl.RED,
        gl.FLOAT,
        flipped
      );
    };

    let field = initial;
    let texel = { x: 1 / initial.width, y: 1 / initial.height };
    const setDepth = (next: DepthLightField) => {
      field = next;
      texel = { x: 1 / next.width, y: 1 / next.height };
      upload(1, depthTexture, next.values, next);
      upload(
        4,
        surfaceTexture,
        smoothDepthSurface(
          next.values,
          next.width,
          next.height,
          next.width * DEPTH_LIGHT_SURFACE_SMOOTHING.radius,
          DEPTH_LIGHT_SURFACE_SMOOTHING.tolerance
        ),
        next
      );
    };
    setDepth(initial);

    const aspect = image.naturalWidth / image.naturalHeight;
    const tanHalf = Math.tan((DEPTH_LIGHT_FOV * Math.PI) / 360);
    const pixel = new Uint8Array(4);

    const setShared = (program: WebGLProgram, settings: DepthLightSettings) => {
      const uniform = (name: string) => gl.getUniformLocation(program, name);
      const range = settings.range;
      const { lightPos, lightDir, reach } = lightFrame(
        settings,
        (point) => depthAtPoint(field, point),
        { aspect, tanHalf }
      );
      const outer = (settings.cone * Math.PI) / 360;
      gl.uniform1i(uniform("uDepth"), 1);
      gl.uniform1i(uniform("uSurface"), 4);
      gl.uniform2f(uniform("uTexel"), texel.x, texel.y);
      gl.uniform1f(uniform("uAspect"), aspect);
      gl.uniform1f(uniform("uTanHalf"), tanHalf);
      gl.uniform1f(uniform("uRange"), range);
      gl.uniform3f(uniform("uLightPos"), ...lightPos);
      gl.uniform3f(uniform("uLightDir"), ...lightDir);
      gl.uniform1f(uniform("uLightReach"), reach);
      gl.uniform1f(uniform("uCosOuter"), Math.cos(outer));
      gl.uniform1f(uniform("uCosInner"), Math.cos(outer * 0.6));
      gl.uniform1f(uniform("uFog"), settings.fog);
      gl.uniform1f(uniform("uThickness"), settings.thickness);
    };

    return {
      setDepth,
      dispose,
      draw(settings, output) {
        if (gl.isContextLost()) {
          return 0;
        }
        const longest = Math.min(
          DEPTH_LIGHT_MAX_RENDER,
          Math.max(
            1,
            Math.round(
              canvas.getBoundingClientRect().width *
                Math.min(window.devicePixelRatio || 1, 2) *
                Math.max(1, 1 / aspect)
            )
          )
        );
        const width =
          output?.width ??
          Math.max(1, Math.round(aspect >= 1 ? longest : longest * aspect));
        const height =
          output?.height ?? Math.max(1, Math.round(width / aspect));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const half = {
          width: Math.max(1, Math.round(width / 2)),
          height: Math.max(1, Math.round(height / 2)),
        };
        const full = { width, height };
        const started = performance.now();

        // Draws one pass into a float texture on its unit, sized to `size`.
        const pass = (
          program: WebGLProgram,
          unit: number,
          target: WebGLTexture,
          size: { width: number; height: number },
          current: { width: number; height: number }
        ) => {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, target);
          if (size.width !== current.width || size.height !== current.height) {
            gl.texImage2D(
              gl.TEXTURE_2D,
              0,
              gl.RGBA16F,
              size.width,
              size.height,
              0,
              gl.RGBA,
              gl.HALF_FLOAT,
              null
            );
          }
          // The texture is the target here, so it is unbound from its unit.
          gl.bindTexture(gl.TEXTURE_2D, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
          gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            target,
            0
          );
          gl.viewport(0, 0, size.width, size.height);
          // biome-ignore lint/correctness/useHookAtTopLevel: WebGL useProgram is not a React hook.
          gl.useProgram(program);
          setShared(program, settings);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.bindTexture(gl.TEXTURE_2D, target);
          return size;
        };
        fogSize = pass(fogProgram, 2, fogTexture, half, fogSize);
        shadowSize = pass(shadowProgram, 3, shadowTexture, full, shadowSize);

        gl.viewport(0, 0, width, height);
        // biome-ignore lint/correctness/useHookAtTopLevel: WebGL useProgram is not a React hook.
        gl.useProgram(mainProgram);
        setShared(mainProgram, settings);
        const uniform = (name: string) =>
          gl.getUniformLocation(mainProgram, name);
        gl.uniform1i(uniform("uImage"), 0);
        gl.uniform1i(uniform("uFogBuffer"), 2);
        gl.uniform2f(uniform("uFogTexel"), 1 / half.width, 1 / half.height);
        gl.uniform1i(uniform("uShadow"), 3);
        gl.uniform2f(uniform("uShadowTexel"), 1 / width, 1 / height);
        gl.uniform3f(uniform("uLightColor"), ...settings.color);
        gl.uniform1f(uniform("uIntensity"), settings.intensity);
        gl.uniform1f(uniform("uAmbient"), settings.ambient);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        // Reading one pixel back waits for the GPU, so the time is the frame's.
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return performance.now() - started;
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
