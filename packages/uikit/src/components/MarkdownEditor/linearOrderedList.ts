import { OrderedList } from "@tiptap/extension-list";
import { guardOrderedListTokenizer } from "./guardOrderedListTokenizer";

const upstreamTokenizer = OrderedList.config.markdownTokenizer;

/**
 * StarterKit's ordered list, whose Markdown tokenizer only does work at a block
 * that opens an ordered list. See `guardOrderedListTokenizer`.
 */
export const LinearOrderedList = OrderedList.extend({
  markdownTokenizer:
    upstreamTokenizer && guardOrderedListTokenizer(upstreamTokenizer),
});
