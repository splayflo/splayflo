import { interacts } from "./interacts";
import type { FreeRange, Member } from "./types";

/**
 * Connected components of the `interacts` relation, so a bundle is spread
 * together with every run it could collide with — including one on a lane a
 * few pixels away, and a second bundle in the same gap. Groups come back in
 * order of their first member, members ascending.
 */
export function groupMembers(
  members: Member[],
  ranges: FreeRange[]
): number[][] {
  const parent = members.map((_, i) => i);
  const find = (i: number): number => {
    let r = i;

    while (parent[r] !== r) {
      parent[r] = parent[parent[r]];
      r = parent[r];
    }

    return r;
  };

  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      if (interacts(members[i], ranges[i], members[j], ranges[j])) {
        const ri = find(i);
        const rj = find(j);

        if (ri !== rj) {
          parent[Math.max(ri, rj)] = Math.min(ri, rj);
        }
      }
    }
  }

  const groups = new Map<number, number[]>();

  for (let i = 0; i < members.length; i++) {
    const root = find(i);
    const group = groups.get(root);

    if (group) {
      group.push(i);
    } else {
      groups.set(root, [i]);
    }
  }

  return [...groups.values()];
}
