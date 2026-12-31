/** "At 3.2 s the camera passes Deck. Move it back or move Deck farther." */
export function cameraPassText(time: number, name: string): string {
  return `At ${time.toFixed(1)} s the camera passes ${name}. Move it back or move ${name} farther.`;
}
