import { IMAGE_TRANSITION_STYLES } from "./constants";
import type { ImageTransitionRenderer } from "./ImageTransition.types";
import {
  IMAGE_TRANSITION_FRAGMENT_SHADER,
  IMAGE_TRANSITION_VERTEX_SHADER,
} from "./imageTransitionShader";
import { coverImageTransitionFraming } from "./utils/coverImageTransitionFraming";

/** Two resident textures; the sequence can contain more than two images. */
export function createImageTransitionRenderer(
  images: ReadonlyMap<string, HTMLImageElement>
): ImageTransitionRenderer {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) {
    throw new Error("This browser cannot preview image transitions.");
  }
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  if (!(program && buffer)) {
    throw new Error("Could not create the image transition renderer.");
  }
  const shaders: WebGLShader[] = [];
  const textures = new Map<string, WebGLTexture>();
  const dispose = () => {
    for (const texture of textures.values()) {
      gl.deleteTexture(texture);
    }
    textures.clear();
    for (const shader of shaders) {
      gl.deleteShader(shader);
    }
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  try {
    for (const [type, text] of [
      [gl.VERTEX_SHADER, IMAGE_TRANSITION_VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, IMAGE_TRANSITION_FRAGMENT_SHADER],
    ] satisfies [number, string][]) {
      const shader = gl.createShader(type);
      if (!shader) {
        throw new Error("Could not create an image transition shader.");
      }
      shaders.push(shader);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(
          gl.getShaderInfoLog(shader) ?? "Image transition shader failed."
        );
      }
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "aPosition");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(
        gl.getProgramInfoLog(program) ??
          "Image transition shader failed to link."
      );
    }
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL API, not a React hook.
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const uniforms = {
      a: gl.getUniformLocation(program, "uA"),
      b: gl.getUniformLocation(program, "uB"),
    };
    const location = (name: string) => gl.getUniformLocation(program, name);
    const cameraA = location("uCameraA"),
      cameraB = location("uCameraB"),
      fitA = location("uFitA"),
      fitB = location("uFitB"),
      motionA = location("uMotionA"),
      motionB = location("uMotionB"),
      directionA = location("uDirectionA"),
      directionB = location("uDirectionB"),
      blend = location("uBlend"),
      time = location("uTime"),
      loopDuration = location("uLoopDuration"),
      style = location("uStyle"),
      progress = location("uProgress"),
      angle = location("uAngle"),
      distortion = location("uDistortion"),
      spin = location("uSpin"),
      softness = location("uSoftness"),
      exit = location("uExit"),
      entry = location("uEntry"),
      outputAspect = location("uAspect"),
      connection = location("uConnection"),
      spinB = location("uSpinB"),
      shear = location("uShear"),
      glitch = location("uGlitch"),
      chromatic = location("uChromatic"),
      imageA = location("uImageA"),
      imageB = location("uImageB");
    const bind = (id: string, unit: number, protectedId: string) => {
      const image = images.get(id);
      if (!image) {
        throw new Error("An image in the sequence is unavailable.");
      }
      gl.activeTexture(gl.TEXTURE0 + unit);
      let texture = textures.get(id);
      if (texture) {
        textures.delete(id);
        textures.set(id, texture);
      } else {
        if (textures.size >= 2) {
          const oldest = [...textures.keys()].find(
            (key) => key !== protectedId
          );
          if (oldest !== undefined) {
            gl.deleteTexture(textures.get(oldest) ?? null);
            textures.delete(oldest);
          }
        }
        texture = gl.createTexture() ?? undefined;
        if (!texture) {
          throw new Error("Could not load an image texture.");
        }
        if (
          Math.max(image.naturalWidth, image.naturalHeight) >
          gl.getParameter(gl.MAX_TEXTURE_SIZE)
        ) {
          throw new Error(
            "An image is larger than this device's texture limit."
          );
        }
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          image
        );
        gl.generateMipmap(gl.TEXTURE_2D);
        textures.set(id, texture);
      }
      gl.bindTexture(gl.TEXTURE_2D, texture);
      return image.naturalWidth / image.naturalHeight;
    };
    return {
      canvas,
      dispose,
      draw: (frame, size) => {
        if (gl.isContextLost()) {
          throw new Error(
            "The graphics context was lost. Reopen the sequence to reload its images."
          );
        }
        if (canvas.width !== size.width || canvas.height !== size.height) {
          canvas.width = size.width;
          canvas.height = size.height;
        }
        gl.viewport(0, 0, size.width, size.height);
        gl.useProgram(program);
        const aspectA = bind(frame.from, 0, frame.to),
          aspectB = bind(frame.to, 1, frame.from),
          aspect = size.width / size.height;
        const sourceFitA = {
          x: Math.min(1, aspect / aspectA),
          y: Math.min(1, aspectA / aspect),
        };
        const sourceFitB = {
          x: Math.min(1, aspect / aspectB),
          y: Math.min(1, aspectB / aspect),
        };
        const effectSpinA = frame.effect?.spin ?? 0;
        const effectSpinB = frame.effect?.spinB ?? effectSpinA;
        const transitionPadding = frame.effect?.connection
          ? ((frame.effect.distortion ?? 0) * 0.4 +
              Math.abs(frame.effect.shear ?? 0) * 0.3) *
            Math.max(0, Math.sin(Math.PI * frame.effect.progress))
          : 0;
        const coverA =
          frame.effect?.connection ||
          frame.imageCoverageA !== undefined ||
          frame.cameraA.rotation !== undefined ||
          frame.cameraA.stretchX !== undefined ||
          frame.cameraA.stretchY !== undefined ||
          frame.cameraA.bend !== undefined ||
          frame.cameraA.noise !== undefined;
        const coverB =
          frame.effect?.connection ||
          frame.imageCoverageB !== undefined ||
          frame.cameraB.rotation !== undefined ||
          frame.cameraB.stretchX !== undefined ||
          frame.cameraB.stretchY !== undefined ||
          frame.cameraB.bend !== undefined ||
          frame.cameraB.noise !== undefined;
        const imagePaddingA =
          frame.imageCoverageA?.padding ??
          Math.abs(frame.cameraA.bend ?? 0) * 0.16 +
            Math.abs(frame.cameraA.noise ?? 0) * 0.05;
        const imagePaddingB =
          frame.imageCoverageB?.padding ??
          Math.abs(frame.cameraB.bend ?? 0) * 0.16 +
            Math.abs(frame.cameraB.noise ?? 0) * 0.05;
        const poseA = coverA
          ? coverImageTransitionFraming(
              frame.cameraA,
              sourceFitA,
              aspect,
              effectSpinA + (frame.cameraA.rotation ?? 0),
              transitionPadding + imagePaddingA,
              frame.imageCoverageA
            )
          : frame.cameraA;
        const poseB = coverB
          ? coverImageTransitionFraming(
              frame.cameraB,
              sourceFitB,
              aspect,
              effectSpinB + (frame.cameraB.rotation ?? 0),
              transitionPadding + imagePaddingB,
              frame.imageCoverageB
            )
          : frame.cameraB;
        gl.uniform1i(uniforms.a, 0);
        gl.uniform1i(uniforms.b, 1);
        gl.uniform2f(
          fitA,
          sourceFitA.x / Math.max(0.125, frame.cameraA.stretchX ?? 1),
          sourceFitA.y / Math.max(0.125, frame.cameraA.stretchY ?? 1)
        );
        gl.uniform2f(
          fitB,
          sourceFitB.x / Math.max(0.125, frame.cameraB.stretchX ?? 1),
          sourceFitB.y / Math.max(0.125, frame.cameraB.stretchY ?? 1)
        );
        gl.uniform3f(cameraA, poseA.x, poseA.y, poseA.zoom);
        gl.uniform3f(cameraB, poseB.x, poseB.y, poseB.zoom);
        gl.uniform1f(motionA, frame.motionA);
        gl.uniform1f(motionB, frame.motionB);
        gl.uniform1f(directionA, frame.directionA);
        gl.uniform1f(directionB, frame.directionB);
        gl.uniform1f(blend, frame.blend);
        gl.uniform1f(time, frame.time);
        gl.uniform1f(loopDuration, frame.loopDuration ?? 0);
        gl.uniform1i(
          style,
          IMAGE_TRANSITION_STYLES[frame.effect?.style ?? "dive"]
        );
        gl.uniform1f(progress, frame.effect?.progress ?? 0);
        gl.uniform1f(angle, frame.effect?.angle ?? 0);
        gl.uniform1f(distortion, frame.effect?.distortion ?? 0);
        gl.uniform1f(spin, frame.effect?.spin ?? 0);
        gl.uniform1f(softness, frame.effect?.softness ?? 0.08);
        gl.uniform2f(
          exit,
          frame.effect?.exit.x ?? 0.5,
          frame.effect?.exit.y ?? 0.5
        );
        gl.uniform2f(
          entry,
          frame.effect?.entry.x ?? 0.5,
          frame.effect?.entry.y ?? 0.5
        );
        gl.uniform1f(outputAspect, aspect);
        gl.uniform1i(connection, frame.effect?.connection ? 1 : 0);
        gl.uniform1f(spinB, frame.effect?.spinB ?? frame.effect?.spin ?? 0);
        gl.uniform1f(shear, frame.effect?.shear ?? 0);
        gl.uniform1f(glitch, frame.effect?.glitch ?? 0);
        gl.uniform1f(chromatic, frame.effect?.chromatic ?? 0);
        gl.uniform3f(
          imageA,
          frame.cameraA.rotation ?? 0,
          frame.cameraA.bend ?? 0,
          frame.cameraA.noise ?? 0
        );
        gl.uniform3f(
          imageB,
          frame.cameraB.rotation ?? 0,
          frame.cameraB.bend ?? 0,
          frame.cameraB.noise ?? 0
        );
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
