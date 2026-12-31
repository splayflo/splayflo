import { parseModelRef } from "@splayflo/models";
import {
  type GenerationMediaNameInput,
  generationMediaName,
} from "@splayflo/sync";

export type GeneratedMediaNameInput = Omit<
  GenerationMediaNameInput,
  "modelId"
> & {
  modelRef: string;
};

export function generatedMediaName({
  modelRef,
  ...input
}: GeneratedMediaNameInput): string {
  return generationMediaName({
    ...input,
    modelId: parseModelRef(modelRef)?.modelId ?? modelRef,
  });
}
