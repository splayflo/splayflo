import { Button } from "@splayflo/uikit";
import type { AgentCanvasAccess } from "./types";

function shellLiteral(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

export function CodexConnectionSetup({
  setup,
  refresh,
}: {
  setup: NonNullable<AgentCanvasAccess["setup"]> | null;
  refresh: () => void;
}) {
  if (setup === null) {
    return (
      <p className="text-muted-foreground text-sm">
        Agent connections are unavailable on this Muse server.
      </p>
    );
  }
  const command = `codex mcp add muse --url ${shellLiteral(setup.endpoint)} --oauth-client-id ${shellLiteral(setup.clientId)}`;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        Connect Codex from a terminal. Use a separate Codex environment for each
        agent. Chats using the same connection share its permissions.
      </p>
      <pre className="whitespace-pre-wrap break-all rounded-field border border-glass-border bg-glass-inset-bg p-3 text-xs">
        <code>{command}</code>
      </pre>
      <p className="text-muted-foreground text-sm">
        In the browser, name the agent and choose <strong>Connect</strong>.
        Return here to grant View or Edit on this canvas.{" "}
        <strong>Connect entire library</strong> includes every synced canvas.
      </p>
      <p className="text-muted-foreground text-sm">
        If Muse is already configured or the browser doesn’t open, run{" "}
        <code>codex mcp login muse</code>. To keep existing access, choose{" "}
        <strong>Replace credentials</strong> and match the agent ID. The old
        credentials will stop working.
      </p>
      <Button
        className="self-start"
        onClick={refresh}
        size="sm"
        type="button"
        variant="outline"
      >
        Check for connection
      </Button>
    </div>
  );
}
