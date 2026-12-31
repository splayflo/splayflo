# Share one Muse canvas with an agent

Start with a synced practice canvas that contains only material you want to share. **View** covers the whole canvas, including cards, prompts, wires and supported media. Attaching selected cards tells the agent where to look. It leaves the rest of the canvas visible.

Muse’s mock mode covers Muse model calls. A connected client can still send content to its own provider and incur charges. Check the client’s settings before connecting it.

## Enable connections

The [local quick start](../README.md#run-muse-locally) leaves agent connections off. Use the same computer, checkout, port and data paths as before. [Sign out](recovery.md#if-sign-out-stops) and stop the server. For a local practice installation with the default settings, restart from the repository root with this command.

```sh
LLM_PROVIDER=mock MUSE_AGENT_ACCESS=1 MUSE_AGENT_EDIT_ENABLED=0 bun --no-install run start
```

For a [self-hosted installation](self-hosting.md), keep its existing service environment and add the two agent settings there. Use the same HTTPS origin. These settings apply to the server on each start. The example leaves editing off for every agent.

## Give one agent View access

1. Sign in, open the practice canvas and choose **Canvas settings → Agent connections**. If a client is already listed, choose **Manage connections** if shown, then **Connect or reconnect**.
2. Follow the connection instructions shown for this server in a separate Codex CLI environment. Chats using the same connection share its permissions. In the browser, check the Muse account, give the agent a recognizable name and choose **Connect** under **Individual canvases**. The new connection starts with no canvases.
3. Return to Muse and choose **Check for connection**. Verify the agent ID, canvas title and **View** role. Leave **Attach the cards selected on the canvas** unchecked for this example. Choose **Share canvas**.
4. Look for **Access saved** and reopen **Agent connections** to verify the role beside that agent. For the image and Viewer in the quick start, the agent can now find the canvas by title and inspect the wire. No model run in Muse is needed.

**Connect entire library** and **Allow library access** include every synced canvas, including future ones. Skip both for this walkthrough. A library connection can edit supported canvases when editing is enabled. The library consent screen also offers management and original media transfer. The separate permission for generation, including billable runs, requires management.

## Review or remove access

- **One canvas.** Select the agent by ID in **Agent connections**. Choose **Revoke canvas access** and check that its entry disappears from the canvas’s active grants. Other grants remain.
- **Every canvas.** For library access or to remove the connection, choose **Disconnect client**, match the agent ID and confirm **Disconnect**. Past edits remain. **Replace credentials** keeps the agent’s access and history.
- **Editing.** To offer **Edit**, the operator must enable `MUSE_AGENT_EDIT_ENABLED=1` and restart. Review any existing Edit grants and library connections first. To change the practice grant, select **Edit** and choose **Save access**. Editing supports changes to cards, prompts and wires. Execution requires separate permission.
- **Previous edits.** In **Canvas settings → Agent activity**, use **Show** to review affected cards. **Undo this change** is available only for eligible edits. A later change or an expired undo window can prevent it.

## If sharing stops

If setup is unavailable, check that the running server has `MUSE_AGENT_ACCESS=1` and uses the standalone default generation mode (`server`). Pausing access leaves existing connections saved. Reconnect and resolve pending saves or imports before sharing. For an unconfirmed change, check the agent ID and requested action before choosing **Retry access check**. Muse may send the request again. Reopen the dialog to verify the resulting access.
