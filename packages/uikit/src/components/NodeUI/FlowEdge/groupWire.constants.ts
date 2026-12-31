/** Route id of the wire from the group socket to the cursor. */
export const GROUP_WIRE_ROUTE_ID = "__group-wire__";
/** Routing node id of the cursor end, as `CONNECTION_PREVIEW_ID` is for a single wire. */
export const GROUP_CURSOR_ROUTE_ID = "__group-cursor__";
/** Routing node id of a temporary group's socket; its box is not a routing obstacle. */
export const GROUP_ORIGIN_ROUTE_ID = "__group-origin__";
/** Prefix of a preview wire's route id; the rest is `${source}:${sourceHandle}`. */
export const GROUP_PREVIEW_ROUTE_PREFIX = "__group-preview__:";
