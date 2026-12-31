/**
 * A control in the message box's toolbar: the model button and each setting
 * menu. Muted like `NodeAction` at rest, with its hover fill; the label sizes
 * the width and truncates first when the panel is narrow.
 */
export const CHAT_COMPOSER_CONTROL_CLASS =
  "inline-flex h-7 min-w-0 shrink items-center gap-1 rounded-md px-2 font-medium font-mono text-muted-foreground text-xs transition-colors hover:bg-glass-inset-bg hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-muted-foreground data-[state=open]:bg-glass-inset-bg data-[state=open]:text-foreground [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:opacity-60";

/** The message box grows with its text up to this many lines, then scrolls. */
export const CHAT_COMPOSER_MAX_ROWS = 10;
