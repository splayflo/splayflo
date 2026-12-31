import type { Editor } from "@tiptap/core";
import * as React from "react";
import { Image as ImageIcon, Video } from "@/icons";
import { cn } from "@/utils/cn";
import type { PromptReferenceOption } from "./types";

type Props = {
  active?: boolean;
  options: readonly PromptReferenceOption[];
  onPick: (option: PromptReferenceOption) => void;
  onDismiss: () => void;
  /** A typed @ keeps the editing caret and its keyboard in the prompt. */
  typing?: { editor: Editor; query: string };
};

export function PromptReferenceChoices({
  active: interactive = true,
  options,
  onPick,
  onDismiss,
  typing,
}: Props) {
  const [search, setSearch] = React.useState("");
  const [selected, setSelected] = React.useState<string>();
  const listId = React.useId();
  const searchRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (interactive && !typing?.editor) {
      searchRef.current?.focus();
    }
  }, [interactive, typing?.editor]);
  const query = (typing?.query ?? search).toLocaleLowerCase();
  const choices = options.filter((option) =>
    option.name.toLocaleLowerCase().includes(query)
  );
  const active = Math.max(
    0,
    choices.findIndex((option) => option.edgeId === selected)
  );
  const activeId = choices.length ? `${listId}-${active}` : undefined;

  function handleKey(event: KeyboardEvent | React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onDismiss();
      return;
    }
    if (
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown" &&
      event.key !== "Enter"
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (!choices.length) {
      return;
    }
    if (event.key === "Enter") {
      const current = choices[active];
      if (current) {
        onPick(current);
      }
    } else {
      const next =
        (active + (event.key === "ArrowDown" ? 1 : -1) + choices.length) %
        choices.length;
      setSelected(choices[next]?.edgeId);
      document
        .getElementById(`${listId}-${next}`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }

  // The editor's keymap would take Enter as a paragraph break before React sees it.
  const keyRef = React.useRef(handleKey);
  keyRef.current = handleKey;
  const editor = interactive ? typing?.editor : undefined;
  React.useEffect(() => {
    if (!editor) {
      return;
    }
    const dom = editor.view.dom;
    const handle = (event: KeyboardEvent) => {
      if (!event.isComposing) {
        keyRef.current(event);
      }
    };
    dom.addEventListener("keydown", handle, true);
    dom.setAttribute("aria-controls", listId);
    return () => {
      dom.removeEventListener("keydown", handle, true);
      dom.removeAttribute("aria-controls");
      dom.removeAttribute("aria-activedescendant");
    };
  }, [editor, listId]);
  React.useEffect(() => {
    if (!editor) {
      return;
    }
    if (activeId) {
      editor.view.dom.setAttribute("aria-activedescendant", activeId);
    } else {
      editor.view.dom.removeAttribute("aria-activedescendant");
    }
  }, [editor, activeId]);

  return (
    <div className="flex flex-col gap-1.5">
      {typing ? null : (
        <input
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded
          aria-label="Find a connected reference"
          className="nodrag nopan rounded-field border border-input bg-glass-inset-bg px-2 py-1.5 text-sm"
          onChange={(event) => {
            setSearch(event.target.value);
            setSelected(undefined);
          }}
          onKeyDown={handleKey}
          placeholder="Find a connected reference…"
          ref={searchRef}
          role="combobox"
          value={search}
        />
      )}
      <div
        aria-label="Connected references"
        className="flex max-h-56 flex-col gap-1 overflow-y-auto"
        id={listId}
        role="listbox"
      >
        {choices.map((option, index) => {
          const Icon = option.kind === "image" ? ImageIcon : Video;
          return (
            <button
              aria-selected={index === active}
              className={cn(
                "nodrag nopan flex w-full items-center gap-2 rounded-field px-2 py-1 text-left text-sm transition-colors hover:bg-glass-inset-bg",
                index === active && "bg-accent text-accent-foreground"
              )}
              id={`${listId}-${index}`}
              key={option.edgeId}
              onClick={() => onPick(option)}
              onMouseDown={(event) => event.preventDefault()}
              role="option"
              tabIndex={-1}
              type="button"
            >
              {option.thumbnail ? (
                <img
                  alt=""
                  className="size-8 shrink-0 rounded-sm object-contain"
                  height={32}
                  src={option.thumbnail}
                  width={32}
                />
              ) : (
                <Icon
                  aria-hidden
                  className="size-8 shrink-0 p-1.5 text-muted-foreground"
                />
              )}
              <span className="min-w-0">
                <span className="block truncate">{option.name}</span>
                <span className="block text-meta text-muted-foreground">
                  Reference {option.kind}
                </span>
              </span>
            </button>
          );
        })}
        {choices.length ? null : (
          <span className="px-2 py-1 text-muted-foreground text-xs">
            No matching references.
          </span>
        )}
      </div>
    </div>
  );
}
