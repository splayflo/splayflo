export function formatImagePrice(pricePerImage: number): string {
  if (pricePerImage < 0) {
    return "Variable";
  }
  if (pricePerImage === 0) {
    return "—";
  }
  return `$${pricePerImage.toFixed(3)}/image`;
}
