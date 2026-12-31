import { expect, test } from "bun:test";
import { agentAvailabilityNotice } from "./agentAvailabilityNotice";

test("manual alternatives stay specific to the disabled action", () => {
  for (const action of ["nameText", "nameImage"] satisfies (
    | "nameText"
    | "nameImage"
  )[]) {
    expect(agentAvailabilityNotice("off", undefined, action).message).toMatch(
      /rename.*manually/i
    );
  }
  const notice = agentAvailabilityNotice("invalid", undefined, "findObjects");
  expect(notice.message).toMatch(/owner.*draw regions/i);
  expect(notice).not.toHaveProperty("model");
  expect(
    agentAvailabilityNotice("host-unconfigured", "test:editor", "replace")
  ).toMatchObject({
    model: "test:editor",
    message: expect.stringMatching(/configure.*keep.*regions/i),
  });
});
