import type { MeResponse } from "@splayflo/wire";
import { Elysia, t } from "elysia";
import { ME_PATH } from "@/core/auth/constants";
import { requirePerson } from "@/core/auth/requestPerson";

const MeSchema = t.Object({
  id: t.String(),
  email: t.String(),
  name: t.String(),
  role: t.Union([t.Literal("admin"), t.Literal("user")]),
  development: t.Boolean(),
});

/**
 * Who is signed in. Muse calls it on load and after any 401 to tell whether
 * it is signed in, and as whom. The gate's person check skips this route, so
 * it always names whoever holds the session now.
 */
export const meRoute = new Elysia().get(
  ME_PATH,
  ({ request }): MeResponse => {
    const person = requirePerson(request);
    return {
      id: person.id,
      email: person.email,
      name: person.name,
      role: person.role,
      development: person.development,
    };
  },
  {
    response: { 200: MeSchema },
    detail: { operationId: "getMe" },
  }
);
