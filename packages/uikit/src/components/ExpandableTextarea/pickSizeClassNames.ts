const SIZE_CLASS_PATTERN =
  /^(min-h-|max-h-|h-|min-w-|max-w-|w-|flex-|grow|shrink|basis-)/;

export function pickSizeClassNames(className: string | undefined): {
  sizeClassName: string;
  restClassName: string;
} {
  if (className === undefined || className === "") {
    return { sizeClassName: "", restClassName: "" };
  }
  const size: string[] = [];
  const rest: string[] = [];
  for (const token of className.split(/\s+/)) {
    if (token === "") {
      continue;
    }
    if (SIZE_CLASS_PATTERN.test(token)) {
      size.push(token);
    } else {
      rest.push(token);
    }
  }
  return {
    sizeClassName: size.join(" "),
    restClassName: rest.join(" "),
  };
}
