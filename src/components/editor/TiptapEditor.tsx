"use client";

import React, { useEffect, useRef } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import LinkExt from "@tiptap/extension-link";
import ImageExt from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Table as TableIcon,
} from "lucide-react";

export function TiptapEditor({
  initialHtml = "",
  onChange,
}: {
  initialHtml?: string;
  onChange: (html: string, json: unknown) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      LinkExt.configure({ openOnClick: false }),
      ImageExt,
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder:
          "Begin your essay, research monograph, or field notes. Use headings, quotes, code blocks, images, or tables...",
      }),
    ],
    content: initialHtml,
    onUpdate({ editor: ed }) {
      onChange(ed.getHTML(), ed.getJSON());
    },
    editorProps: {
      attributes: {
        class: "folio-prose min-h-[340px] focus:outline-none px-1 py-2",
      },
    },
  });

  useEffect(() => {
    if (editor && initialHtml && editor.getHTML() === "<p></p>") {
      editor.commands.setContent(initialHtml);
    }
  }, [editor, initialHtml]);

  if (!editor) {
    return (
      <div className="min-h-[360px] rounded-2xl border border-hairline bg-surface p-6 text-sm text-ink-muted">
        Preparing writing desk...
      </div>
    );
  }

  function addLink() {
    const url = window.prompt("Enter citation or link URL (https://...)");
    if (url && editor) {
      editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    }
  }

  async function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("scope", "article-image");
    const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok && data.url) {
      const alt = window.prompt("Describe this image (alt text):", file.name) || file.name;
      editor.chain().focus().setImage({ src: data.url, alt }).run();
    }
    e.target.value = "";
  }

  const tools = [
    {
      label: "Heading 2",
      icon: Heading2,
      active: editor.isActive("heading", { level: 2 }),
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "Heading 3",
      icon: Heading3,
      active: editor.isActive("heading", { level: 3 }),
      action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      label: "Bold",
      icon: Bold,
      active: editor.isActive("bold"),
      action: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "Italic",
      icon: Italic,
      active: editor.isActive("italic"),
      action: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "Bullet list",
      icon: List,
      active: editor.isActive("bulletList"),
      action: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "Numbered list",
      icon: ListOrdered,
      active: editor.isActive("orderedList"),
      action: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "Blockquote",
      icon: Quote,
      active: editor.isActive("blockquote"),
      action: () => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      label: "Code block",
      icon: Code,
      active: editor.isActive("codeBlock"),
      action: () => editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      label: "Insert link",
      icon: LinkIcon,
      active: editor.isActive("link"),
      action: addLink,
    },
    {
      label: "Insert image",
      icon: ImagePlus,
      active: false,
      action: () => fileInputRef.current?.click(),
    },
    {
      label: "Insert table",
      icon: TableIcon,
      active: editor.isActive("table"),
      action: () =>
        editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    },
  ];

  return (
    <div className="rounded-3xl border border-hairline bg-surface shadow-card">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleImagePick}
        className="sr-only"
      />
      <div
        role="toolbar"
        aria-label="Formatting options"
        className="flex flex-wrap items-center gap-1 border-b border-hairline px-4 py-2.5"
      >
        {tools.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.label}
              type="button"
              onClick={t.action}
              title={t.label}
              aria-label={t.label}
              className={`rounded-lg p-2 transition-colors ${
                t.active
                  ? "bg-accent-soft text-accent-ink"
                  : "text-ink-muted hover:bg-surface-muted hover:text-ink"
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
      </div>
      <div className="px-6 py-4">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
