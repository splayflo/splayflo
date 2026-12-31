import { resetEdgeRoutes } from "@splayflo/uikit";
import { resetFlowCascade } from "@/stores/flowCascade";
import { resetFlowCascadeBlock } from "@/stores/flowCascadeBlock";
import { resetFlowChatHistories } from "@/stores/flowChatHistories";
import {
  abortAllFlowChatStreams,
  resetFlowChatFailures,
} from "@/stores/flowChatStreams";
import { resetFlowLlmBatchProgress } from "@/stores/flowLlmBatchProgress";
import { resetFlowLlmCompletions } from "@/stores/flowLlmCompletions";
import { resetFlowLlmHistories } from "@/stores/flowLlmHistories";
import { resetFlowLlmRunStreams } from "@/stores/flowLlmRunStreams";
import { resetFlowMediaImports } from "@/stores/flowMediaImports";
import { resetFlowMediaNamingSkips } from "@/stores/flowMediaNamingSkips";
import { resetFlowNodeStates } from "@/stores/flowNodeStates";
import { resetFlowOpenPanel } from "@/stores/flowOpenPanel";
import { resetFlowPlayingScene } from "@/stores/flowPlayingScene";
import { resetFlowRunLifecycles } from "@/stores/flowRunLifecycles";
import { resetFlowRuns } from "@/stores/flowRuns";
import { resetFlowTextEditorHistories } from "@/stores/flowTextEditorHistories";

/** Wipe all per-canvas ephemeral state (called on canvas switch). */
export function resetFlowEphemera(): void {
  resetEdgeRoutes();
  resetFlowCascade();
  resetFlowCascadeBlock();
  resetFlowNodeStates();
  resetFlowRuns();
  resetFlowRunLifecycles();
  resetFlowLlmCompletions();
  resetFlowLlmRunStreams();
  resetFlowLlmHistories();
  resetFlowTextEditorHistories();
  resetFlowChatHistories();
  // A reply streaming on the canvas that closes is lost: nothing is stored.
  abortAllFlowChatStreams();
  resetFlowChatFailures();
  resetFlowLlmBatchProgress();
  resetFlowMediaImports();
  resetFlowMediaNamingSkips();
  resetFlowPlayingScene();
  resetFlowOpenPanel();
}
