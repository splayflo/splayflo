import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
const { createMuseFlowRegistry } = await import(
  "../src/components/Flow/flowRegistry"
);
const { REFUSING_MEDIA } = await import(
  "../src/components/Flow/fixtures/refusingMedia"
);
const registry = createMuseFlowRegistry({ media: REFUSING_MEDIA });
const nodes = [...registry.definitions.values()]
  .filter((d) => !d.hidden || d.kind === "group")
  .map((d) => {
    const local = new Set(d.localDataKeys);
    const fragments = d.fragmentDataKeys ?? [];
    const state = d.createState();
    const inputs = d.inputs.map((handle) => ({
      handle,
      single: registry.singleInputHandles.has(handle),
    }));
    const targetsFor = (handle: string, data: Record<string, unknown>) =>
      [...registry.definitions.values()].flatMap((target) =>
        target.inputs
          .filter((input) =>
            registry.isValidConnection(d.kind, handle, target.kind, input, {
              sourceData: data,
            })
          )
          .map((input) => `${target.kind}/${input}`)
      );
    const variantsFor = (handle: string) => {
      if (!["coalesce", "reduce", "viewer", "trim"].includes(d.kind)) {
        return undefined;
      }
      const variants: Record<string, string[]> = {};
      const datatypes = [
        ...new Set([
          ...Object.values(registry.handleDatatypes),
          "image-collection",
          "video-collection",
          "audio",
          "video",
          "image",
          "markdown",
        ]),
      ];
      for (const datatype of datatypes) {
        for (const selector of ["newest", "all"]) {
          const data = {
            ...state,
            datatype,
            selector,
            media: {
              kind: datatype,
              mime: datatype === "video" ? "video/mp4" : "audio/mpeg",
              name: "file",
              assetId: "a".repeat(64),
              size: 128,
              durationMs: 1000,
              width: 16,
              height: 16,
            },
          };
          variants[`${datatype}/${selector}`] = targetsFor(handle, data);
        }
      }
      return variants;
    };
    const outputs = d.outputs.map((handle) => ({
      handle,
      label: d.outputLabels?.[handle] ?? handle,
      variations: variantsFor(handle),
      datatype:
        registry.dynamicOutputDatatypes[handle]?.(state) ??
        registry.handleDatatypes[handle],
      targets: [...registry.definitions.values()].flatMap((target) =>
        target.inputs
          .filter((input) =>
            registry.isValidConnection(d.kind, handle, target.kind, input, {
              sourceData: state,
            })
          )
          .map((input) => `${target.kind}/${input}`)
      ),
    }));
    return {
      kind: d.kind,
      title: d.title,
      ...(d.kind === "chat" || d.kind === "select"
        ? {
            dynamicTargets: targetsFor(
              d.kind === "chat" ? "chat-prompt:example" : "select-item:example",
              state
            ),
          }
        : {}),
      sizeHint: { width: d.initialWidth ?? 0, height: d.initialHeight ?? 0 },
      inputs,
      outputs,
      fragments,
      localKeys: [...local],
      state: Object.fromEntries(
        Object.entries(state).filter(
          ([key]) => !(local.has(key) || fragments.includes(key))
        )
      ),
      settings: (d.undoableDataKeys ?? []).filter(
        (k) => !(local.has(k) || fragments.includes(k))
      ),
      ...(d.sizing !== "hint"
        ? { width: d.initialWidth, height: d.initialHeight }
        : {}),
    };
  });
await Bun.write(
  new URL(
    "../../server/src/domains/muse/agentAccess/graph/musePasteAliases.json",
    import.meta.url
  ),
  `${JSON.stringify(
    {
      targetHandleAliases: registry.targetHandleAliases,
      removedSourceHandles: [...registry.removedSourceHandles],
    },
    null,
    2
  )}\n`
);
await Bun.write(
  new URL(
    "../../server/src/domains/muse/agentAccess/graph/museCanvasCatalog.json",
    import.meta.url
  ),
  `${JSON.stringify(nodes, null, 2)}\n`
);
process.exit(0);
