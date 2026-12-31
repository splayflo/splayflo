import {
  type PromptAttributes,
  type PromptChild,
  type PromptElement,
  UnsupportedPromptError,
} from "./promptTree";

function escapeText(text: string): string {
  return text.replace(/[!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~-]/gu, "\\$&");
}

function fenceFor(text: string, minimum: number): string {
  const size = Math.max(
    minimum,
    ...[...text.matchAll(/`+/gu)].map(([run]) => run.length + 1)
  );
  return "`".repeat(size);
}

function renderReference(attributes: PromptAttributes): string {
  const { edgeId, kind, name, sourceId, sourceHandle } = attributes;
  const json = JSON.stringify({ edgeId, kind, name, sourceId, sourceHandle });
  const encoded = encodeURIComponent(json).replace(
    /[!'()*_~.-]/gu,
    (char) => `%${char.charCodeAt(0).toString(16)}`
  );
  return `:muse-ref[${encoded}]`;
}

function renderInline(children: PromptChild[]): string {
  return children
    .map((child) => {
      if (child.type === "element") {
        if (child.name === "hardBreak") {
          return "  \n";
        }
        if (child.name === "promptReference") {
          return renderReference(child.attributes);
        }
        throw new UnsupportedPromptError(
          "The saved prompt contains an unsupported inline element."
        );
      }
      return child.runs
        .map(({ insert, attributes }) => {
          let text = escapeText(insert);
          if (attributes.code) {
            const fence = fenceFor(insert, 1);
            const pad =
              insert.startsWith("`") ||
              insert.endsWith("`") ||
              (insert.startsWith(" ") &&
                insert.endsWith(" ") &&
                insert.trim() !== "")
                ? " "
                : "";
            text = `${fence}${pad}${insert}${pad}${fence}`;
          }
          if (attributes.bold) {
            text = `**${text}**`;
          }
          if (attributes.italic) {
            text = `*${text}*`;
          }
          if (attributes.strike) {
            text = `~~${text}~~`;
          }
          if (attributes.link) {
            const { href, title } = attributes.link;
            const suffix =
              typeof title === "string"
                ? ` "${title.replace(/["\\]/gu, "\\$&")}"`
                : "";
            text = `[${text}](<${href}>${suffix})`;
          }
          return text;
        })
        .join("");
    })
    .join("");
}

function containerChildren(block: PromptElement): PromptElement[] {
  return block.children.map((child) => {
    if (child.type === "element") {
      return child;
    }
    throw new UnsupportedPromptError(
      "The saved prompt has text outside a Markdown block."
    );
  });
}

function renderBlock(block: PromptElement): string {
  switch (block.name) {
    case "paragraph":
      return renderInline(block.children);
    case "heading": {
      const { level } = block.attributes;
      if (
        typeof level !== "number" ||
        !Number.isInteger(level) ||
        level < 1 ||
        level > 6
      ) {
        throw new UnsupportedPromptError(
          "The saved prompt has an invalid heading level."
        );
      }
      return `${"#".repeat(level)} ${renderInline(block.children)}`;
    }
    case "horizontalRule":
      return "---";
    case "blockquote":
      return serializeAgentPrompt(containerChildren(block))
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "bulletList":
    case "orderedList": {
      const start = block.attributes.start;
      return containerChildren(block)
        .map((item, index) => {
          if (item.name !== "listItem") {
            throw new UnsupportedPromptError(
              "The saved prompt has an unsupported list item."
            );
          }
          const prefix =
            typeof start === "number" ? `${start + index}. ` : "- ";
          const [first, ...rest] = containerChildren(item);
          if (!first || first.name !== "paragraph") {
            throw new UnsupportedPromptError(
              "Every list item must begin with text."
            );
          }
          let text = renderBlock(first);
          for (const child of rest) {
            text +=
              child.name === "bulletList" || child.name === "orderedList"
                ? "\n"
                : "\n\n";
            text += renderBlock(child);
          }
          const [initial, ...lines] = text.split("\n");
          const indent = " ".repeat(prefix.length);
          return [
            `${prefix}${initial}`,
            ...lines.map((line) => (line === "" ? "" : indent + line)),
          ].join("\n");
        })
        .join("\n");
    }
    case "codeBlock": {
      const text = block.children
        .map((child) =>
          child.type === "text"
            ? child.runs.map(({ insert }) => insert).join("")
            : ""
        )
        .join("");
      const fence = fenceFor(text, 3);
      return `${fence}${block.attributes.language ?? ""}\n${text}\n${fence}`;
    }
    default:
      throw new UnsupportedPromptError(
        "The saved prompt contains an unsupported Markdown block."
      );
  }
}

export function serializeAgentPrompt(blocks: PromptElement[]): string {
  return blocks.map(renderBlock).join("\n\n");
}
