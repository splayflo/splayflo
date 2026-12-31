export function videoGenerationContentUrl(id: string): string {
  return `https://openrouter.ai/api/v1/videos/${encodeURIComponent(id)}/content`;
}
