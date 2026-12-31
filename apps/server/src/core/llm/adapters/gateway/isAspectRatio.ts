export function isAspectRatio(value: string): value is `${number}:${number}` {
  const match = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(value);
  if (match === null) {
    return false;
  }
  const width = Number(match[1]);
  const height = Number(match[2]);
  return (
    Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0
  );
}
