import { TEXT_INPUT_TYPES } from "./constants";

export function isTextField(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) {
    return true;
  }
  if (target instanceof HTMLInputElement) {
    const type = target.type;
    return TEXT_INPUT_TYPES.some((name) => name === type);
  }
  return target instanceof HTMLElement && target.isContentEditable;
}
