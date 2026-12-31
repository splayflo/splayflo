import type { Editor, EditorEvents } from "@tiptap/core";
import * as React from "react";
import { NodeAction } from "@/components/NodeUI/Node/NodeAction";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "@/components/Popover";
import { AtSign } from "@/icons";
import { PromptReferenceChoices } from "./PromptReferenceChoices";
import { readReferenceQuery } from "./readReferenceQuery";
import type { PromptReferenceOption } from "./types";

export type PromptReferenceInsertHandle = {
  openForSelection: (trigger: HTMLButtonElement) => void;
};

type Menu = { kind: "button" | "selection" } | { kind: "typed"; query: string };

export function PromptReferenceInsert({
  editor,
  hideTrigger,
  options,
  ref,
}: {
  ref?: React.Ref<PromptReferenceInsertHandle>;
  editor: Editor;
  hideTrigger: boolean;
  options: readonly PromptReferenceOption[];
}) {
  const [menu, setMenu] = React.useState<Menu | null>(null);
  const selectionTrigger = React.useRef<HTMLButtonElement>(null);
  // Radix keeps its content mounted for its exit animation. Keep the last mode
  // visible through that exit so dismissing a typed query never mounts a search box.
  const lastMenu = React.useRef<Menu | null>(null);
  if (menu) {
    lastMenu.current = menu;
  }
  const shownMenu = menu ?? lastMenu.current;

  const hasOptions = options.length > 0;
  React.useImperativeHandle(
    ref,
    () => ({
      openForSelection(trigger) {
        if (hasOptions && !editor.state.selection.empty) {
          selectionTrigger.current = trigger;
          setMenu({ kind: "selection" });
        }
      },
    }),
    [editor, hasOptions]
  );
  React.useEffect(() => {
    if (!hasOptions) {
      setMenu(null);
      return;
    }
    function onTransaction({ transaction }: EditorEvents["transaction"]) {
      if (!(transaction.docChanged || transaction.selectionSet)) {
        return;
      }
      const token = readReferenceQuery(editor.state);
      const focused = editor.view.hasFocus();
      setMenu((current) => {
        if (current && current.kind !== "typed") {
          return current;
        }
        if (!(token && focused && (transaction.docChanged || current))) {
          return null;
        }
        return { kind: "typed", query: token.query };
      });
    }
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor, hasOptions]);

  const caretAnchor = {
    current: {
      contextElement: editor.view.dom,
      getBoundingClientRect: () => {
        const { left, top, right, bottom } = editor.view.coordsAtPos(
          editor.state.selection.from
        );
        return new DOMRect(left, top, right - left, bottom - top);
      },
    },
  };

  function pick(option: PromptReferenceOption) {
    const selection =
      menu?.kind === "typed"
        ? readReferenceQuery(editor.state)
        : editor.state.selection;
    setMenu(null);
    if (!selection) {
      return;
    }
    editor
      .chain()
      .focus()
      .insertContentAt(
        { from: selection.from, to: selection.to },
        { type: "promptReference", attrs: option }
      )
      .run();
  }

  return (
    <Popover
      onOpenChange={(open) => setMenu(open ? { kind: "button" } : null)}
      open={menu !== null && hasOptions}
    >
      {shownMenu && shownMenu.kind !== "button" ? (
        <PopoverAnchor virtualRef={caretAnchor} />
      ) : null}
      <PopoverTrigger asChild>
        <NodeAction
          aria-hidden={hideTrigger || undefined}
          className="inert:pointer-events-none inert:opacity-0 transition-[color,background-color,border-color,opacity]"
          disabled={!options.length}
          inert={hideTrigger}
          onMouseDown={(event) => event.preventDefault()}
          shape="text"
        >
          <AtSign aria-hidden />
          Insert reference
        </NodeAction>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Insert reference"
        className="nodrag nopan nowheel w-64 p-2"
        collisionPadding={8}
        data-inline-expand-focus-portal=""
        onCloseAutoFocus={(event) => {
          event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setMenu(null);
          editor.view.focus();
        }}
        onInteractOutside={(event) => {
          // A second press on the toolbar trigger can land during the picker's exit.
          if (
            event.target instanceof Node &&
            selectionTrigger.current?.contains(event.target)
          ) {
            event.preventDefault();
          }
        }}
        onOpenAutoFocus={(event) => {
          if (menu?.kind === "typed") {
            event.preventDefault();
          }
        }}
      >
        <p className="mb-1.5 px-1 text-meta text-muted-foreground">
          Insert reference
        </p>
        <PromptReferenceChoices
          active={menu !== null && hasOptions}
          onDismiss={() => {
            setMenu(null);
            editor.view.focus();
          }}
          onPick={pick}
          options={options}
          typing={
            shownMenu?.kind === "typed"
              ? { editor, query: shownMenu.query }
              : undefined
          }
        />
      </PopoverContent>
    </Popover>
  );
}
