import { expect, test } from "bun:test";
import type { ModelCatalogState } from "@splayflo/flow";
import { providerDirectoryRows } from "./providerDirectoryRows";

const catalog: ModelCatalogState = {
  models: [],
  hosts: ["kie", "anthropic"],
  isStale: false,
  isLoading: false,
};

test("the directory distinguishes configured services, server-only adapters and providers without endpoints", () => {
  expect(
    providerDirectoryRows(catalog, "configured").map((row) => [
      row.label,
      row.status,
    ])
  ).toEqual([
    ["Kie.ai", "Configured"],
    ["Vercel", "Not connected"],
    ["OpenRouter", "Not connected"],
    ["fal", "Not connected"],
    ["Anthropic", "Server only"],
    ["OpenAI", "No direct models yet"],
  ]);
});

test("a discovery failure cannot make a configured service look disconnected", () => {
  const rows = providerDirectoryRows(
    { ...catalog, isStale: true },
    "configured"
  );
  expect(rows.find((row) => row.id === "vercel")?.status).toBe("Not checked");
  expect(rows.find((row) => row.id === "kie")?.status).toBe("Configured");
  const offline = providerDirectoryRows(
    { ...catalog, hosts: [], isStale: true },
    "configured"
  );
  expect(
    offline.some((row) => row.configured || row.status === "Not connected")
  ).toBe(false);
});

test("samples and partial refreshes cannot advertise a live provider", () => {
  const mock: ModelCatalogState = { ...catalog, hosts: ["vercel"] };
  for (const rows of [
    providerDirectoryRows(mock, "mock-only"),
    providerDirectoryRows(catalog, "unconfigured"),
    providerDirectoryRows(catalog, undefined),
    providerDirectoryRows(catalog, "unknown"),
    providerDirectoryRows({ ...catalog, isLoading: true }, "configured"),
  ]) {
    expect(rows.some((row) => row.status === "Configured")).toBe(false);
    expect(rows.find((row) => row.id === "openai")?.status).toBe(
      "No direct models yet"
    );
  }
  expect(
    providerDirectoryRows(mock, "mock-only").find((row) => row.id === "vercel")
      ?.status
  ).toBe("Not connected");
  expect(
    providerDirectoryRows(catalog, "unknown").find((row) => row.id === "kie")
      ?.status
  ).toBe("Not checked");
});
