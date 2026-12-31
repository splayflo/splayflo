/**
 * Lets go of the live view's renderer. Its effect runs again on the same canvas
 * when the model changes, and in development when React tests a remount; a
 * context lost on a canvas that stays breaks every renderer made on it after
 * (`getShaderPrecisionFormat` answers null, and three throws "Cannot read
 * properties of null (reading 'precision')"). So the context is given up only
 * with the canvas: once it has left the page.
 */
export function releaseLiveRenderer(
  renderer: { dispose: () => void; forceContextLoss: () => void },
  canvas: { isConnected: boolean }
): void {
  renderer.dispose();
  if (!canvas.isConnected) {
    renderer.forceContextLoss();
  }
}
