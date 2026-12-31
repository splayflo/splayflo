import { llmMockEnabled } from "@splayflo/uikit";
import { IMAGE_UPSCALE_KIND } from "@/nodes/imageUpscale/constants";
import { MOCK_MODE_CHANGED } from "@/nodes/llm/constants";
import { GENERATIVE_NODE_KINDS } from "@/nodes/llm/isGenerativeNodeKind";
import { MODEL3D_KIND } from "@/nodes/model3d/constants";
import { REPLACE_KIND } from "@/nodes/replace/constants";
import { SEGMENT_IMAGE_KIND } from "@/nodes/segmentImage/constants";
import { VIDEO_UPSCALE_KIND } from "@/nodes/videoUpscale/constants";
import { isVersionedOutputKind } from "@/utils/isVersionedOutputKind";
import { endCascade, tryStartCascade } from "../../stores/flowCascade";
import { $flowNodeRunners } from "../../stores/flowNodeRunners";
import { $flowNodeStates } from "../../stores/flowNodeStates";
import { $flowRuns } from "../../stores/flowRuns";
import {
  type CascadeEdge,
  type CascadeNode,
  collectCascadePlan,
} from "../collectCascadePlan/collectCascadePlan";

// Local tools can still consume an upstream result after a mode change.
const MODEL_RUNNERS = new Set<string>([
  ...GENERATIVE_NODE_KINDS,
  IMAGE_UPSCALE_KIND,
  VIDEO_UPSCALE_KIND,
  SEGMENT_IMAGE_KIND,
  MODEL3D_KIND,
  REPLACE_KIND,
]);

export type RunCascadeArgs = {
  targetNodeId: string;
  nodes: readonly CascadeNode[];
  edges: readonly CascadeEdge[];
  includedEdgeIds?: ReadonlySet<string>;
  // Include runner-backed kinds even when they have zero required inputs by
  // mapping them to [] so missing-runner preflight can still classify them.
  requiredInputHandles: Readonly<Record<string, readonly string[]>>;
};

export type CascadeResult =
  | { status: "completed" }
  | {
      status: "blocked";
      blockerIds: readonly string[];
      blockedEdgeIds: readonly string[];
    }
  | { status: "busy" }
  | { status: "cycle"; nodeIds: readonly string[] }
  | { status: "failed"; nodeId: string; error?: string };

export async function runCascade(args: RunCascadeArgs): Promise<CascadeResult> {
  const edges = args.includedEdgeIds
    ? args.edges.filter((edge) => args.includedEdgeIds?.has(edge.id))
    : args.edges;
  const runStamps: Record<string, number> = {};
  const runs = $flowRuns.get();
  for (const [nodeId, run] of Object.entries(runs)) {
    runStamps[nodeId] = run.ranAt;
  }

  const runnerIds = new Set<string>();
  for (const nodeId of $flowNodeRunners.get().keys()) {
    runnerIds.add(nodeId);
  }
  const states = $flowNodeStates.get();
  const requiredRunnerKinds = new Set(Object.keys(args.requiredInputHandles));
  const nodeKinds = new Map(args.nodes.map((node) => [node.id, node.kind]));
  const requiredHandlesByKind = new Map<string, ReadonlySet<string>>();
  for (const [nodeKind, handles] of Object.entries(args.requiredInputHandles)) {
    requiredHandlesByKind.set(nodeKind, new Set(handles));
  }
  const parentEdges = new Map<string, string[]>();
  for (const edge of edges) {
    const parents = parentEdges.get(edge.target) ?? [];
    parents.push(edge.source);
    parentEdges.set(edge.target, parents);
  }
  const isRequiredEdge = (
    targetNodeId: string,
    targetHandle: string | null
  ) => {
    if (targetHandle === null) {
      return false;
    }

    const requiredHandles =
      requiredHandlesByKind.get(nodeKinds.get(targetNodeId) ?? "") ??
      new Set<string>();

    return requiredHandles.has(targetHandle);
  };
  const requiredCascadeIds = new Set<string>();
  const requiredCascadeFrontier = [args.targetNodeId];
  while (requiredCascadeFrontier.length > 0) {
    const currentNodeId = requiredCascadeFrontier.pop();
    if (currentNodeId === undefined) {
      continue;
    }

    for (const edge of edges) {
      if (
        edge.target !== currentNodeId ||
        !isRequiredEdge(currentNodeId, edge.targetHandle) ||
        requiredCascadeIds.has(edge.source)
      ) {
        continue;
      }

      requiredCascadeIds.add(edge.source);
      requiredCascadeFrontier.push(edge.source);
    }
  }

  const requiredTargetParentCount = (() => {
    let count = 0;
    for (const edge of edges) {
      if (
        edge.target === args.targetNodeId &&
        isRequiredEdge(args.targetNodeId, edge.targetHandle)
      ) {
        count += 1;
      }
    }
    return count;
  })();

  const plan = collectCascadePlan({
    targetNodeId: args.targetNodeId,
    nodes: args.nodes,
    edges,
    states,
    runStamps,
    runnerIds,
    requiredInputHandles: args.requiredInputHandles,
  });

  if (plan.status === "cycle") {
    return { status: "cycle", nodeIds: plan.nodeIds };
  }

  if (!$flowNodeRunners.get().has(args.targetNodeId)) {
    return {
      status: "failed",
      nodeId: args.targetNodeId,
      error: "Missing runner",
    };
  }

  const runnerLikeIds = new Set(runnerIds);
  for (const nodeId of Object.keys(runStamps)) {
    runnerLikeIds.add(nodeId);
  }
  // Only runners publish `ready` or `dirty`. Image and media nodes publish
  // `running` while a file loads and `error` when it fails, and never
  // register a runner; guessing from those states would report them as a
  // missing runner instead of letting the planner block on them.
  for (const [nodeId, state] of Object.entries(states)) {
    if (state === "ready" || state === "dirty") {
      runnerLikeIds.add(nodeId);
    }
  }
  for (const node of args.nodes) {
    if (!requiredRunnerKinds.has(node.kind)) {
      continue;
    }

    runnerLikeIds.add(node.id);
  }
  const freshnessCache = new Map<string, boolean>();
  const isRunnerLikeFresh = (
    nodeId: string,
    computing: ReadonlySet<string>
  ): boolean => {
    const cached = freshnessCache.get(nodeId);
    if (cached !== undefined) {
      return cached;
    }

    if (computing.has(nodeId)) {
      return false;
    }

    // As in `collectCascadePlan`: a `ready` node has nothing to send.
    if (states[nodeId] === "dirty" || states[nodeId] === "ready") {
      freshnessCache.set(nodeId, false);
      return false;
    }

    // As in `collectCascadePlan`: a node that keeps versions and holds output stays.
    if (
      states[nodeId] === "complete" &&
      nodeId !== args.targetNodeId &&
      isVersionedOutputKind(nodeKinds.get(nodeId))
    ) {
      freshnessCache.set(nodeId, true);
      return true;
    }

    const stamp = runStamps[nodeId];
    if (stamp === undefined) {
      const fresh = states[nodeId] === "complete";
      freshnessCache.set(nodeId, fresh);
      return fresh;
    }

    const nextComputing = new Set(computing);
    nextComputing.add(nodeId);

    for (const parentId of parentEdges.get(nodeId) ?? []) {
      if (!runnerLikeIds.has(parentId)) {
        continue;
      }

      const parentStamp = runStamps[parentId];
      if (parentStamp === undefined) {
        const parentState = states[parentId];
        if (parentState === "idle" || parentState === "complete") {
          continue;
        }

        freshnessCache.set(nodeId, false);
        return false;
      }

      if (parentStamp > stamp || !isRunnerLikeFresh(parentId, nextComputing)) {
        freshnessCache.set(nodeId, false);
        return false;
      }
    }

    freshnessCache.set(nodeId, true);
    return true;
  };

  const walkMissingRunnerPreflight = (
    startIds: readonly string[],
    traverseDeferred: boolean
  ): { failure: CascadeResult | null; deferred: readonly string[] } => {
    const walkFrontier = [...startIds];
    const walkSeen = new Set(walkFrontier);
    const walkDeferred: string[] = [];

    while (walkFrontier.length > 0) {
      const currentNodeId = walkFrontier.pop();
      if (currentNodeId === undefined) {
        continue;
      }

      for (const edge of edges) {
        if (
          edge.target !== currentNodeId ||
          !requiredCascadeIds.has(edge.source) ||
          !runnerLikeIds.has(edge.source)
        ) {
          continue;
        }

        if (!runnerIds.has(edge.source)) {
          if (states[edge.source] === "idle") {
            if (
              currentNodeId === args.targetNodeId &&
              requiredTargetParentCount === 1
            ) {
              continue;
            }

            return {
              failure: {
                status: "failed",
                nodeId: edge.source,
                error: "Missing runner",
              },
              deferred: [],
            };
          }

          if (isRunnerLikeFresh(edge.source, new Set())) {
            if (traverseDeferred) {
              if (!walkSeen.has(edge.source)) {
                walkSeen.add(edge.source);
                walkFrontier.push(edge.source);
              }
            } else {
              walkDeferred.push(edge.source);
            }
            continue;
          }

          return {
            failure: {
              status: "failed",
              nodeId: edge.source,
              error: "Missing runner",
            },
            deferred: [],
          };
        }

        if (walkSeen.has(edge.source)) {
          continue;
        }

        walkSeen.add(edge.source);
        walkFrontier.push(edge.source);
      }
    }

    return { failure: null, deferred: walkDeferred };
  };

  const { failure: phase1Failure, deferred: phase1Deferred } =
    walkMissingRunnerPreflight([args.targetNodeId], false);
  if (phase1Failure) {
    return phase1Failure;
  }

  if (plan.status === "blocked") {
    return {
      status: "blocked",
      blockerIds: plan.blockerIds,
      blockedEdgeIds: plan.blockedEdgeIds,
    };
  }

  const { failure: phase2Failure } = walkMissingRunnerPreflight(
    phase1Deferred,
    true
  );
  if (phase2Failure) {
    return phase2Failure;
  }

  if (plan.status === "busy") {
    return { status: "busy" };
  }

  // No await may sit between collectCascadePlan / preflights and tryStartCascade.
  const mockAtRun = llmMockEnabled();
  const lockedNodeIds = [...plan.order, args.targetNodeId];
  if (!tryStartCascade({ targetNodeId: args.targetNodeId, lockedNodeIds })) {
    return { status: "busy" };
  }
  let currentNodeId = args.targetNodeId;
  try {
    for (const nodeId of [...plan.order, args.targetNodeId]) {
      currentNodeId = nodeId;

      const runner = $flowNodeRunners.get().get(nodeId);
      if (runner === undefined) {
        return {
          status: "failed",
          nodeId,
          error: "Missing runner",
        };
      }

      // One click authorized every model call in this cascade in its original mode.
      if (
        MODEL_RUNNERS.has(nodeKinds.get(nodeId) ?? "") &&
        llmMockEnabled() !== mockAtRun
      ) {
        return { status: "failed", nodeId, error: MOCK_MODE_CHANGED };
      }
      const outcome = await runner();
      if (!outcome.ok) {
        return {
          status: "failed",
          nodeId,
          error: outcome.error,
        };
      }
    }

    return { status: "completed" };
  } catch (error: unknown) {
    return {
      status: "failed",
      nodeId: currentNodeId,
      error: error instanceof Error ? error.message : undefined,
    };
  } finally {
    endCascade(args.targetNodeId);
  }
}
