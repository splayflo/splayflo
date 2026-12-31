import { Elysia, t } from "elysia";
import { ROUTES } from "@/constants/routes";

const HealthResponseSchema = t.Object({
  status: t.Literal("ok"),
  domain: t.Literal("muse"),
});

export const museHealthRoute = new Elysia().get(
  ROUTES.MUSE.HEALTH,
  (): { status: "ok"; domain: "muse" } => ({
    status: "ok",
    domain: "muse",
  }),
  {
    response: { 200: HealthResponseSchema },
    detail: { operationId: "museHealth" },
  }
);
