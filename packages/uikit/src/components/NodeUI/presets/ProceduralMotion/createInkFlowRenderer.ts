import type { InkFlowRenderer } from "./InkFlow.types";
import {
  INK_FLOW_FRAGMENT_SHADER,
  INK_FLOW_VERTEX_SHADER,
} from "./inkFlowShader";

export async function createInkFlowRenderer(): Promise<InkFlowRenderer> {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) {
    throw new Error("This browser cannot render procedural ink.");
  }
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const shaders: WebGLShader[] = [];
  let disposed = false;
  const dispose = () => {
    if (disposed) {
      return;
    }
    disposed = true;
    for (const shader of shaders) {
      gl.deleteShader(shader);
    }
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  if (!(program && buffer)) {
    dispose();
    throw new Error("Could not create the procedural ink renderer.");
  }
  try {
    for (const [type, source] of [
      [gl.VERTEX_SHADER, INK_FLOW_VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, INK_FLOW_FRAGMENT_SHADER],
    ] satisfies [number, string][]) {
      const shader = gl.createShader(type);
      if (!shader) {
        throw new Error("Could not create a procedural ink shader.");
      }
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) ?? "Ink shader failed.");
      }
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "aPosition");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(
        gl.getProgramInfoLog(program) ?? "Ink shader link failed."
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
      resolution: gl.getUniformLocation(program, "uResolution"),
      time: gl.getUniformLocation(program, "uTime"),
      seed: gl.getUniformLocation(program, "uSeed"),
      swirl: gl.getUniformLocation(program, "uSwirl"),
      scale: gl.getUniformLocation(program, "uScale"),
      stretch: gl.getUniformLocation(program, "uStretch"),
      filaments: gl.getUniformLocation(program, "uFilaments"),
      cells: gl.getUniformLocation(program, "uCells"),
      relief: gl.getUniformLocation(program, "uRelief"),
      flow: gl.getUniformLocation(program, "uFlow"),
    };
    return {
      canvas,
      dispose,
      draw(frame, size) {
        if (disposed || gl.isContextLost()) {
          throw new Error("The procedural ink renderer is unavailable.");
        }
        if (canvas.width !== size.width || canvas.height !== size.height) {
          canvas.width = size.width;
          canvas.height = size.height;
        }
        gl.viewport(0, 0, size.width, size.height);
        gl.useProgram(program);
        gl.uniform2f(uniforms.resolution, size.width, size.height);
        gl.uniform1f(uniforms.time, frame.time);
        gl.uniform1f(uniforms.seed, frame.settings.seed);
        gl.uniform1f(uniforms.swirl, frame.settings.swirl);
        gl.uniform1f(uniforms.scale, frame.settings.scale);
        gl.uniform1f(uniforms.stretch, frame.settings.stretch);
        gl.uniform1f(uniforms.filaments, frame.settings.filaments);
        gl.uniform1f(uniforms.cells, frame.settings.cells);
        gl.uniform1f(uniforms.relief, frame.settings.relief);
        gl.uniform1f(uniforms.flow, frame.settings.flow);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
