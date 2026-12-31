import { expect, test } from "bun:test";
import { operationAvailability } from "./operationAvailability";

test("agent discovery and preparation cannot advertise a sample adapter as live", () => {
  const availability = (
    mock: boolean,
    route: { ok: true; provider: "mock" | "kie" } | { ok: false }
  ) => operationAvailability({ host: "kie", mock, person: undefined, route });
  expect(availability(false, { ok: true, provider: "mock" })).toEqual({
    state: "unavailable",
    reason: "route-unavailable",
  });
  expect(availability(true, { ok: true, provider: "mock" })).toEqual({
    state: "available",
  });
  expect(availability(false, { ok: true, provider: "kie" })).toEqual({
    state: "available",
  });
  expect(availability(false, { ok: false })).toEqual({
    state: "unavailable",
    reason: "host-unconfigured",
  });
});
