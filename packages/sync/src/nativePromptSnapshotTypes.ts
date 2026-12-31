export type NativePromptAttribute = string | number | boolean | null;
export type NativePromptAttributes = Record<string, NativePromptAttribute>;
export type NativePromptMark = Record<string, NativePromptAttributes>;
export type NativePromptText = {
  type: "text";
  delta: { insert: string; attributes?: NativePromptMark }[];
};

export type NativePromptElement = {
  type: "element";
  name: string;
  attributes: NativePromptAttributes;
  children: NativePromptChild[];
};

export type NativePromptChild = NativePromptText | NativePromptElement;
export type NativePromptSnapshot = NativePromptElement[];
