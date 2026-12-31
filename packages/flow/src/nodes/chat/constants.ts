/** The fence line that opens and closes a prompt block. */
/** The info string right after the opening fence. */
/** What a block reads as when its fence carries no `name`. */
export {
  DEFAULT_PROMPT_BLOCK_NAME,
  PROMPT_BLOCK_FENCE,
  PROMPT_BLOCK_LANGUAGE,
} from "@splayflo/wire";

export const PROMPT_BLOCK_ID_PREFIX = "p-";

/** Base-36 characters after the prefix. */
export const PROMPT_BLOCK_ID_LENGTH = 4;

/** Longest edge of an image attached to a chat message, in pixels. */
export const CHAT_IMAGE_MAX_DIMENSION = 2000;

/**
 * Sent after the chat's Context on every request, so the model writes prompts
 * the app can find and revise. New blocks have no ID. Revisions reuse the
 * ID the app assigned to the original block.
 */
export const CHAT_PROMPT_BLOCK_RULES = `When you write a prompt that is meant to be used, put it in its own fenced block:

\`\`\`prompt name="Short name"
The whole prompt.
\`\`\`

Text outside these blocks is conversation and is never used as a prompt. Put one prompt in each block.
When asked for a sequence, write one named block for each step in the requested order. Each block should contain the complete prompt for that step.
A new prompt's block has no id. The app gives every block an id and shows it to you in the conversation.
To revise a prompt, write the whole revised prompt again in a new block with the same id, for example \`\`\`prompt id="p-7k2f" name="Clean schematic". Use only ids that appear in this conversation.
The name is a short label and may change.`;

/** How long an explicit cache entry lives after the request that wrote it. */
export const CHAT_CACHE_TTL_MS = 3_600_000;

/** The model a new chat card starts on. */
export const CHAT_DEFAULT_MODEL_REF = "vercel:openai/gpt-6.2-sol";

/** The settings a new chat card starts with. */
export const CHAT_DEFAULT_SETTINGS = { effort: "medium" } satisfies Readonly<
  Record<string, string>
>;

/** The kind of a saved chat card. */
export const CHAT_NODE_KIND = "chat";

/** Chat fields stored in the shared canvas document. */
export const CHAT_DATA_KEYS = {
  kind: "kind",
  modelRef: "modelRef",
  settings: "settings",
} satisfies Readonly<Record<string, string>>;

/** What the panel says, with Send off, when the stored conversation fails validation. No path starts a new one yet. */
export const UNREADABLE_CONVERSATION = "This conversation can't be read.";

/** The `sourceHandle` of a prompt version a chat put on the canvas. No wire carries it. */
export const CHAT_PROMPT_HANDLE = "chat-prompt";

/** Per-block output handles share this prefix. */
export const CHAT_PROMPT_SOURCE_PREFIX = `${CHAT_PROMPT_HANDLE}:`;

/** The passive provenance anchor on a linked text editor. */
export const CHAT_PROMPT_TARGET_HANDLE = "chat-prompt-origin";

/**
 * Screen pixels between a prompt put on the canvas and the screen edge a pan
 * brings it to, when its spot beside the chat lies off screen. A feel value.
 */
export const PUT_ON_CANVAS_VIEW_MARGIN_PX = 32;

/**
 * How long after the last keystroke a chat's unsent message is written to
 * the node: the canvas autosave's own delay, so typing schedules one save.
 */
export const CHAT_DRAFT_WRITE_MS = 500;
