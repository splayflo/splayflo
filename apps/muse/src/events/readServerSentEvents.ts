export type ServerSentEvent = { event: string; data: string };

/**
 * The events of a `text/event-stream` body, in order. A blank line ends an
 * event; `event:` names it (default "message") and each `data:` line adds a
 * line of data; `:` lines are comments and dispatch nothing. An event the
 * body ends inside of is dropped, as the SSE spec does.
 */
export async function* readServerSentEvents(
  body: ReadableStream<Uint8Array>
): AsyncGenerator<ServerSentEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let name = "";
  let data: string[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        return;
      }
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const raw = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
        if (line === "") {
          if (name !== "" || data.length > 0) {
            yield {
              event: name === "" ? "message" : name,
              data: data.join("\n"),
            };
          }
          name = "";
          data = [];
        } else if (!line.startsWith(":")) {
          const colon = line.indexOf(":");
          const field = colon < 0 ? line : line.slice(0, colon);
          const rest = colon < 0 ? "" : line.slice(colon + 1);
          const fieldValue = rest.startsWith(" ") ? rest.slice(1) : rest;
          if (field === "event") {
            name = fieldValue;
          } else if (field === "data") {
            data.push(fieldValue);
          }
        }
        newline = buffer.indexOf("\n");
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
