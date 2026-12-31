import { expect, test } from "bun:test";
import {
  appendFlowEdge,
  createDatatypeConnectionValidator,
  createFlowNode,
  createNodeRegistry,
  findCompatibleNodeTargets,
  type FlowNodeDefinition,
} from "@splayflo/flow";

// The picker uses the definitions without mounting React cards.
const probe = {
  kind: "probe",
  title: "Greenhouse probe",
  defaultPosition: { x: 0, y: 0 },
  inputs: [],
  outputs: ["humidity-out", "temperature-out"],
  createState: () => ({ kind: "probe", humidityPercent: 70, celsius: 8 }),
  component: () => null,
} satisfies FlowNodeDefinition<Record<string, unknown>>;

const alarm = {
  kind: "frostAlarm",
  title: "Frost alarm",
  defaultPosition: { x: 360, y: 0 },
  inputs: ["temperature-in"],
  requiredInputs: ["temperature-in"],
  outputs: [],
  createState: () => ({ kind: "frostAlarm", thresholdCelsius: 2 }),
  component: () => null,
} satisfies FlowNodeDefinition<Record<string, unknown>>;

const outputTypes = {
  "humidity-out": "relativeHumidity",
  "temperature-out": "celsius",
};

const greenhouse = createNodeRegistry<Record<string, unknown>>({
  definitions: [probe, alarm],
  handleDatatypes: outputTypes,
  isValidConnection: createDatatypeConnectionValidator(outputTypes, {
    "temperature-in": ["celsius"],
  }),
  singleInputHandles: new Set(["temperature-in"]),
});

test("dragging temperature offers the frost alarm, humidity does not", () => {
  const temperature = findCompatibleNodeTargets(greenhouse, {
    kind: "probe",
    handleId: "temperature-out",
    fromSource: true,
  });
  expect(temperature).toEqual([
    {
      kind: "frostAlarm",
      sourceHandle: "temperature-out",
      targetHandle: "temperature-in",
    },
  ]);
  expect(
    findCompatibleNodeTargets(greenhouse, {
      kind: "probe",
      handleId: "humidity-out",
      fromSource: true,
    })
  ).toEqual([]);
});

test("dragging back from the alarm skips the first, incompatible output", () => {
  expect(
    findCompatibleNodeTargets(greenhouse, {
      kind: "frostAlarm",
      handleId: "temperature-in",
      fromSource: false,
    })
  ).toEqual([
    {
      kind: "probe",
      sourceHandle: "temperature-out",
      targetHandle: "temperature-in",
    },
  ]);
});

test("a second probe replaces the wire to the same single input", () => {
  const north = createFlowNode(probe, "north");
  const south = createFlowNode(probe, "south");
  const frost = createFlowNode(alarm, "frost");
  const connection = {
    source: north.id,
    sourceHandle: "temperature-out",
    target: frost.id,
    targetHandle: "temperature-in",
  };
  const first = appendFlowEdge([], connection, greenhouse.singleInputHandles);
  expect(first).toMatchObject([{ source: "north", target: "frost" }]);
  const next = appendFlowEdge(
    first,
    { ...connection, source: south.id },
    greenhouse.singleInputHandles
  );
  expect(next).toHaveLength(1);
  expect(next[0]).toMatchObject({
    source: "south",
    sourceHandle: "temperature-out",
    target: "frost",
    targetHandle: "temperature-in",
  });
});
