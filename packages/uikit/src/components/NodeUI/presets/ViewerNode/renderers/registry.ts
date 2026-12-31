import type { ViewerRenderer } from "../ViewerNode.types";
import { JsonRenderer } from "./JsonRenderer/JsonRenderer";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { MediaRenderer } from "./MediaRenderer";
import { TextRenderer } from "./TextRenderer";

const registry = new Map<string, ViewerRenderer>();

/** Later registration wins — apps may override the built-in defaults. */
export function registerViewerRenderer(renderer: ViewerRenderer): void {
  registry.set(renderer.datatype, renderer);
}

export function resolveViewerRenderer(
  datatype: string
): ViewerRenderer | undefined {
  return registry.get(datatype);
}

// Built-in defaults. Apps may override any of these via registerViewerRenderer.
registerViewerRenderer({ datatype: "text", Component: TextRenderer });
registerViewerRenderer({ datatype: "markdown", Component: MarkdownRenderer });
registerViewerRenderer({ datatype: "json", Component: JsonRenderer });
registerViewerRenderer({
  datatype: "image",
  Component: MediaRenderer,
  fit: "fill",
  indexLayout: "strip",
});
registerViewerRenderer({
  datatype: "audio",
  Component: MediaRenderer,
  fit: "measure",
  indexLayout: "tabs",
});
registerViewerRenderer({
  datatype: "video",
  Component: MediaRenderer,
  fit: "fill",
  indexLayout: "strip",
});
