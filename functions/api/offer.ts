import { json, launchTaken } from "../../src/lib/premium-server";
import { type Ctx, configured } from "../_types";

/** GET /api/offer: launch slots taken so far, for the counter in the Premium box. */
export async function onRequestGet({ env }: Ctx): Promise<Response> {
  if (!configured(env)) return json({ error: "not_configured" }, 503);
  return json({ taken: await launchTaken(env.PREMIUM) }, 200, {
    "Cache-Control": "public, max-age=60",
  });
}
