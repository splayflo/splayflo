import type {
  RoutingOperation,
  RoutingRequest,
} from "@splayflo/models/contracts/types";
import { routeMessageContent } from "./routeMessageContent";

/** Every included reference use is conserved in edge/item order. */
export function routeReferenceImages(
  request: RoutingRequest,
  operation: RoutingOperation
) {
  return routeMessageContent(request, operation);
}
