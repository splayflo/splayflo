import type { MarkedExtension, MarkedOptions, Token, TokensList } from "marked";
import { Marked, marked } from "marked";

/**
 * A `marked` of one editor's own, for `Markdown.configure({ marked })`.
 *
 * `@tiptap/markdown` registers every custom tokenizer on the `marked` it is
 * given, once per editor it creates, and by default that is the module-wide
 * singleton. So each editor ever mounted — a text editor mounts a new one on
 * every pop and collapse — added one more copy, and the lexer runs every copy
 * at every block. A tab that had opened a few text editors held 36 copies and
 * froze for 6 s on a 100 KB document. A private instance holds the
 * registrations of the editor built from it — two under React StrictMode,
 * which builds the editor twice — and goes away with it.
 *
 * The option is typed as the `marked` function, so this builds one the same
 * way `marked` builds its own singleton, over a fresh `Marked`.
 */
export function createEditorMarked(): typeof marked {
  const instance = new Marked();

  function editorMarked(
    src: string,
    options: MarkedOptions & { async: true }
  ): Promise<string>;
  function editorMarked(
    src: string,
    options: MarkedOptions & { async: false }
  ): string;
  function editorMarked(
    src: string,
    options?: MarkedOptions | null
  ): string | Promise<string>;
  function editorMarked(
    src: string,
    options?: MarkedOptions | null
  ): string | Promise<string> {
    return instance.parse(src, options);
  }

  function setOptions(options: MarkedOptions): typeof marked {
    instance.setOptions(options);
    editorMarked.defaults = instance.defaults;
    return editorMarked;
  }

  editorMarked.options = setOptions;
  editorMarked.setOptions = setOptions;
  editorMarked.getDefaults = marked.getDefaults;
  editorMarked.defaults = instance.defaults;
  editorMarked.use = (...extensions: MarkedExtension[]): typeof marked => {
    instance.use(...extensions);
    editorMarked.defaults = instance.defaults;
    return editorMarked;
  };
  editorMarked.walkTokens = (
    tokens: Token[] | TokensList,
    callback: Parameters<Marked["walkTokens"]>[1]
  ) => instance.walkTokens(tokens, callback);
  editorMarked.parseInline = instance.parseInline;
  editorMarked.Parser = marked.Parser;
  // As on the singleton, `parser` is the static one: without options it reads
  // marked's module defaults. @tiptap/markdown never calls it.
  editorMarked.parser = marked.parser;
  editorMarked.Renderer = marked.Renderer;
  editorMarked.TextRenderer = marked.TextRenderer;
  editorMarked.Lexer = marked.Lexer;
  editorMarked.lexer = <ParserOutput = string, RendererOutput = string>(
    src: string,
    options?: MarkedOptions<ParserOutput, RendererOutput>
  ): TokensList =>
    options ? marked.Lexer.lex(src, options) : instance.lexer(src);
  editorMarked.Tokenizer = marked.Tokenizer;
  editorMarked.Hooks = marked.Hooks;
  editorMarked.parse = editorMarked;

  return editorMarked;
}
