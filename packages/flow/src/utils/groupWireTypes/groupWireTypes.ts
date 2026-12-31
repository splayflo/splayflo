export type GroupMember = {
  id: string;
  kind: string | undefined;
  data: Record<string, unknown>;
  outputs: readonly string[];
};
export type GroupTarget = {
  nodeId: string;
  kind: string | undefined;
  handleId: string;
};
export type GroupMemberNodeInput = {
  id: string;
  data: Record<string, unknown>;
  parentId?: string;
  selected?: boolean;
  position: { x: number; y: number };
  measured?: { width?: number; height?: number };
  width?: number;
  height?: number;
  initialWidth?: number;
  initialHeight?: number;
  internals: {
    handleBounds?: { source?: readonly { id?: string | null }[] | null } | null;
  };
};
export type OutputDefinitions = ReadonlyMap<
  string,
  { outputs: readonly string[] }
>;
