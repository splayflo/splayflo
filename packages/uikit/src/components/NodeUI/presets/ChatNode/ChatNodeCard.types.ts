import type * as React from "react";
import type { NodeState } from "@/components/NodeUI/Node/Node.types";

export type ChatNodeCardProps = {
  title: React.ReactNode;
  modelName: string;
  messageCount: number;
  /** The latest revision of each prompt block the chat has written. */
  prompts: readonly {
    id: string;
    handleId: string;
    name: string;
    revision: number;
    onCanvas: boolean;
  }[];
  /** Whether the prompt outputs can start or receive a wire drag. */
  promptsConnectable?: boolean;
  /** Output carrying the ordered collection of saved prompts. */
  sequenceHandleId?: string;
  /** A `Node.Row` for the Inputs socket. */
  inputsRow: React.ReactNode;
  /** A `Node.Row` for the Context socket. */
  contextRow: React.ReactNode;
  headerActions: React.ReactNode;
  /** The card is being dragged. */
  lifted?: boolean;
  /** The card is active: its conversation is open in the panel beside the canvas. */
  active?: boolean;
  /** The card's run state; idle when absent. */
  state?: NodeState;
};
