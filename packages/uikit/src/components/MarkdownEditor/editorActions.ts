import type { Editor } from "@tiptap/core";
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  type IconComponent,
  Italic,
  Link,
  List,
  ListOrdered,
  RemoveFormatting,
  SquareCode,
  Strikethrough,
  TextQuote,
} from "@/icons";

export type EditorAction = {
  id: string;
  label: string;
  icon: IconComponent;
  isActive: (editor: Editor) => boolean;
  run: (editor: Editor) => void;
};

export const EDITOR_ACTIONS: EditorAction[] = [
  {
    icon: Bold,
    id: "bold",
    isActive: (editor) => editor.isActive("bold"),
    label: "Bold",
    run: (editor) => editor.chain().focus().toggleBold().run(),
  },
  {
    icon: Italic,
    id: "italic",
    isActive: (editor) => editor.isActive("italic"),
    label: "Italic",
    run: (editor) => editor.chain().focus().toggleItalic().run(),
  },
  {
    icon: Strikethrough,
    id: "strike",
    isActive: (editor) => editor.isActive("strike"),
    label: "Strikethrough",
    run: (editor) => editor.chain().focus().toggleStrike().run(),
  },
  {
    icon: Code,
    id: "code",
    isActive: (editor) => editor.isActive("code"),
    label: "Inline code",
    run: (editor) => editor.chain().focus().toggleCode().run(),
  },
  {
    icon: Heading1,
    id: "h1",
    isActive: (editor) => editor.isActive("heading", { level: 1 }),
    label: "Heading 1",
    run: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    icon: Heading2,
    id: "h2",
    isActive: (editor) => editor.isActive("heading", { level: 2 }),
    label: "Heading 2",
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    icon: Heading3,
    id: "h3",
    isActive: (editor) => editor.isActive("heading", { level: 3 }),
    label: "Heading 3",
    run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    icon: List,
    id: "bulletList",
    isActive: (editor) => editor.isActive("bulletList"),
    label: "Bullet list",
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    icon: ListOrdered,
    id: "orderedList",
    isActive: (editor) => editor.isActive("orderedList"),
    label: "Ordered list",
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    icon: TextQuote,
    id: "blockquote",
    isActive: (editor) => editor.isActive("blockquote"),
    label: "Blockquote",
    run: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    icon: Link,
    id: "link",
    isActive: (editor) => editor.isActive("link"),
    label: "Link",
    run: (editor) => {
      if (editor.isActive("link")) {
        editor.chain().focus().unsetLink().run();
        return;
      }
      const url = window.prompt("Link URL");
      if (url) {
        editor.chain().focus().setLink({ href: url }).run();
      }
    },
  },
  {
    icon: RemoveFormatting,
    id: "clearFormatting",
    isActive: () => false,
    label: "Clear formatting",
    run: (editor) => editor.chain().focus().unsetAllMarks().clearNodes().run(),
  },
];

export const TOOLBAR_ONLY_ACTIONS: EditorAction[] = [
  {
    icon: SquareCode,
    id: "codeBlock",
    isActive: (editor) => editor.isActive("codeBlock"),
    label: "Code block",
    run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
];
