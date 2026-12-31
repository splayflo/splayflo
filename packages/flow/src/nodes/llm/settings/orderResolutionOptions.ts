const RESOLUTION = /^(\d+(?:\.\d+)?)([pk]?)$/i;

/** Contracts sort strings alphabetically. Rank tiers for display only. */
export function orderResolutionOptions(options: readonly string[]): string[] {
  const rank = (option: string) => {
    if (option === "auto") {
      return -1;
    }
    const match = RESOLUTION.exec(option);
    if (!match) {
      return Number.MAX_VALUE;
    }
    return Number(match[1]) * (match[2].toLowerCase() === "k" ? 1024 : 1);
  };
  return [...options].sort((a, b) => rank(a) - rank(b));
}
