import { markdownLookBack } from "@llm-ui/markdown";
import {
  type BlockMatch,
  type LLMOutputComponent,
  throttleBasic,
  useLLMOutput,
} from "@llm-ui/react";
import { isValidElement, type ReactNode } from "react";
import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/utils/cn";
import type { ViewerRendererProps } from "../ViewerNode.types";
import { SvgBlock } from "./SvgBlock";

const SVG_FENCE_LANGUAGES = new Set(["svg", "xml"]);
const SVG_OPENING_TAG = /^\s*<svg[\s>]/i;

function svgSourceFromFence(
  className: string | undefined,
  children: ReactNode
): string | null {
  const language = /language-([\w+-]+)/.exec(className ?? "")?.[1];

  if (language === undefined || !SVG_FENCE_LANGUAGES.has(language)) {
    return null;
  }

  const source = typeof children === "string" ? children : null;

  return source !== null && SVG_OPENING_TAG.test(source) ? source : null;
}

const components: Components = {
  code({ className, children, ...props }) {
    const svg = svgSourceFromFence(className, children);

    if (svg !== null) {
      return <SvgBlock source={svg} />;
    }

    return (
      <code
        className={cn(
          className &&
            "block overflow-x-auto rounded-md bg-glass-inset-bg p-2 font-mono text-xs",
          className
        )}
        {...props}
      >
        {children}
      </code>
    );
  },
  pre({ children }) {
    if (
      isValidElement<{ className?: string; children?: ReactNode }>(children) &&
      svgSourceFromFence(children.props.className, children.props.children) !==
        null
    ) {
      return <>{children}</>;
    }

    return <pre className="overflow-x-auto">{children}</pre>;
  },
  // A wide table scrolls in its own box rather than widening the reading pane.
  table({ children, ...props }) {
    return (
      <div className="overflow-x-auto">
        <table {...props}>{children}</table>
      </div>
    );
  },
};

import { useViewerDensity } from "../ViewerDensityContext";

const MARKDOWN_BASE_CLASSES =
  "space-y-2 wrap-anywhere text-foreground [&_a]:underline [&_blockquote]:border-glass-inset-border [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_code:not([class*='language-'])]:px-1 [&_code]:rounded [&_code]:bg-glass-inset-bg [&_code]:font-mono [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-medium [&_li]:ml-4 [&_ol]:list-decimal [&_pre]:wrap-normal [&_table]:w-full [&_table]:wrap-normal [&_td]:border [&_td]:border-glass-inset-border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-glass-inset-border [&_th]:px-2 [&_th]:py-1 [&_ul]:list-disc";

const NODE_TYPE_SCALE =
  "text-sm [&_code]:text-xs [&_h1]:text-base [&_h2]:text-sm [&_h3]:text-sm [&_table]:text-xs";

const EXPANDED_TYPE_SCALE =
  "text-base leading-7 [&_code]:text-sm [&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_table]:text-sm";

function ThinkingBlock({
  text,
  complete,
}: {
  text: string;
  complete: boolean;
}) {
  return (
    <details
      className="rounded-md border border-glass-inset-border bg-glass-inset-bg p-2"
      data-slot="viewer-markdown-thinking"
      open={complete ? undefined : true}
    >
      <summary className="font-medium text-muted-foreground text-xs hover:text-foreground">
        {complete ? "Thought process" : "Thinking..."}
      </summary>
      <div className="mt-2 whitespace-pre-wrap text-muted-foreground text-xs italic">
        {text.trim()}
      </div>
    </details>
  );
}

type MarkdownRendererProps = ViewerRendererProps & {
  isStreaming?: boolean;
  reasoning?: string;
  /** Spacing and leading on top of the density's type scale (the chat's). */
  proseClassName?: string;
};

/** The same classes while streaming and after, so nothing jumps at the end. */
function useMarkdownClassName(proseClassName: string | undefined): string {
  const density = useViewerDensity();
  return cn(
    MARKDOWN_BASE_CLASSES,
    density === "expanded" ? EXPANDED_TYPE_SCALE : NODE_TYPE_SCALE,
    proseClassName
  );
}

function StaticMarkdown({
  content,
  proseClassName,
}: {
  content: string;
  proseClassName?: string;
}) {
  return (
    <div
      className={useMarkdownClassName(proseClassName)}
      data-slot="viewer-markdown"
    >
      <ReactMarkdown components={components} remarkPlugins={[remarkGfm]}>
        {content}
      </ReactMarkdown>
    </div>
  );
}

const StreamingMarkdownBlock: LLMOutputComponent = ({ blockMatch }) => (
  <ReactMarkdown components={components} remarkPlugins={[remarkGfm]}>
    {blockMatch.output}
  </ReactMarkdown>
);

function StreamingMarkdown({
  content,
  proseClassName,
}: {
  content: string;
  proseClassName?: string;
}) {
  const className = useMarkdownClassName(proseClassName);
  const { blockMatches } = useLLMOutput({
    llmOutput: content,
    isStreamFinished: false,
    fallbackBlock: {
      component: StreamingMarkdownBlock,
      lookBack: markdownLookBack(),
    },
    throttle: throttleBasic({
      readAheadChars: 1,
      targetBufferChars: 1,
      adjustPercentage: 0.95,
      frameLookBackMs: 500,
      windowLookBackMs: 200,
    }),
  });

  return (
    <div className={className} data-slot="viewer-markdown">
      {blockMatches.map((blockMatch: BlockMatch) => (
        <blockMatch.block.component
          blockMatch={blockMatch}
          key={`${blockMatch.startIndex}-${blockMatch.isComplete}`}
        />
      ))}
    </div>
  );
}

export function MarkdownRenderer({
  value,
  isStreaming = false,
  reasoning = "",
  proseClassName,
}: MarkdownRendererProps) {
  const content = typeof value === "string" ? value : "";
  return (
    <div className="space-y-2">
      {reasoning === "" ? null : (
        <ThinkingBlock complete={!isStreaming} text={reasoning} />
      )}
      {isStreaming ? (
        <StreamingMarkdown content={content} proseClassName={proseClassName} />
      ) : (
        <StaticMarkdown content={content} proseClassName={proseClassName} />
      )}
    </div>
  );
}
