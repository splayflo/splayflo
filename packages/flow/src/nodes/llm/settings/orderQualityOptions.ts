import { AUTO_QUALITY } from "./constants";
import { orderSettingOptions } from "./orderSettingOptions";

export function orderQualityOptions(options: readonly string[]): string[] {
  return [
    ...options.filter((option) => option === AUTO_QUALITY),
    ...orderSettingOptions(options.filter((option) => option !== AUTO_QUALITY)),
  ];
}
