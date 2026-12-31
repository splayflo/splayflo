/** TanStack handles AbortError before it processes a canceled loader's result. */
export function assertCanvasLoadActive(
  launch: AbortSignal | undefined,
  route: AbortSignal | undefined
): void {
  if (launch?.aborted || route?.aborted) {
    throw new DOMException("Canvas load canceled", "AbortError");
  }
}
