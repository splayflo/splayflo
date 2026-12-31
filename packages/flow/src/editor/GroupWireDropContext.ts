import type { XYPosition } from "@xyflow/react";
import { createContext } from "react";

export const GroupWireDropContext = createContext<
  ((client: XYPosition, memberIds: readonly string[]) => void) | null
>(null);
