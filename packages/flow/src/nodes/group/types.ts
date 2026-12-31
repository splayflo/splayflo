export type GroupNodeState = {
  /** `getNodeKind` reads `data.kind`, not `node.type`. */
  kind: "group";
  /** The user's name. Empty means the frame shows the kind title. */
  name: string;
  nameCleared: boolean;
};
