"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { NoteItem } from "@/features/home/types";
import {
  ChevronRight,
  Download,
  Fullscreen,
  Paperclip,
  X,
  Loader2,
} from "lucide-react";
import Link from "next/link";
import NoteToolbar from "./NoteToolbar";
import LinkPreviewCard from "./LinkPreviewCard";
import NoteLabel, { getNoteLabels } from "./NoteLabel";
import ResizableNoteImage from "./ResizableNoteImage";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { useColorPickerStore } from "@/store/useColorPickerStore";
import {
  extractUrls,
  getLinkPreview,
} from "@/features/notes/utils/link-preview";
import {
  formatFileSize,
  getFileIcon,
  getCardTextColor,
} from "@/features/notes/utils/utils";

export interface NoteCardProps {
  note: NoteItem;
  isSelected?: boolean;
  onClick?: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onUpdate?: (updates: Partial<NoteItem>) => void;
  onDelete?: (id: string) => void;
  onArchive?: (id: string) => void;
  className?: string;
  style?: React.CSSProperties;
  disableLayoutAnimation?: boolean;
  isModal?: boolean;
  isRestoring?: boolean;
  onClose?: () => void;
}

export default function NoteCard({
  note,
  isSelected = false,
  onClick,
  onPointerDown,
  onUpdate,
  onDelete,
  onArchive,
  className = "",
  style,
  disableLayoutAnimation = false,
  isModal = false,
  isRestoring = false,
  onClose,
}: NoteCardProps) {
  const activeColorPickerNoteId = useColorPickerStore((s) => s.activeNoteId);
  const isColorPickerOpenOnThisCard = activeColorPickerNoteId === note.id;
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isToolbarActive = isColorPickerOpenOnThisCard || isMenuOpen;
  const textColor = getCardTextColor(note.color);
  const labelCount = getNoteLabels(note).length;
  const activeTitleClass = textColor.title.includes("group-hover:text-blue-600")
    ? "text-blue-600 font-semibold"
    : textColor.title;
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const fetchingUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const el = titleRef.current;
    if (el && isModal) {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [note?.title, isModal]);

  useEffect(() => {
    if (contentRef.current && isModal && note) {
      if (
        contentRef.current.innerHTML !== (note.content || "") &&
        document.activeElement !== contentRef.current
      ) {
        contentRef.current.innerHTML = note.content || "";
      }
    }
  }, [note?.content, note?.id, isModal]);

  useEffect(() => {
    if (!note || !isModal) return;
    const urls = [
      ...extractUrls(note.content || ""),
      ...extractUrls(note.title || ""),
    ];
    if (urls.length === 0) return;

    for (const url of urls) {
      const existing = note.linkPreviews?.find((p) => p.url === url);
      if ((existing && existing.image) || fetchingUrlsRef.current.has(url)) {
        continue;
      }
      fetchingUrlsRef.current.add(url);
      setIsLoadingPreview(true);
      getLinkPreview(url)
        .then((preview) => {
          if (preview) {
            const currentPreviews = note.linkPreviews || [];
            const updatedPreviews = currentPreviews.some(
              (p) => p.url === preview.url,
            )
              ? currentPreviews.map((p) =>
                  p.url === preview.url ? preview : p,
                )
              : [...currentPreviews, preview];
            onUpdate?.({ linkPreviews: updatedPreviews });
          }
        })
        .finally(() => {
          fetchingUrlsRef.current.delete(url);
          setIsLoadingPreview(false);
        });
    }
  }, [
    note?.content,
    note?.title,
    note?.id,
    isModal,
    onUpdate,
    note?.linkPreviews,
  ]);

  const handleModalPaste = async (
    e: React.ClipboardEvent<HTMLTextAreaElement | HTMLDivElement>,
  ) => {
    const text = e.clipboardData.getData("text");
    if (!text || !note) return;
    const urls = extractUrls(text);
    if (urls.length === 0) return;

    setIsLoadingPreview(true);
    try {
      for (const url of urls) {
        const existing = note.linkPreviews?.find((p) => p.url === url);
        if ((existing && existing.image) || fetchingUrlsRef.current.has(url)) {
          continue;
        }
        fetchingUrlsRef.current.add(url);
        try {
          const preview = await getLinkPreview(url);
          if (preview) {
            const currentPreviews = note.linkPreviews || [];
            const updatedPreviews = currentPreviews.some(
              (p) => p.url === preview.url,
            )
              ? currentPreviews.map((p) =>
                  p.url === preview.url ? preview : p,
                )
              : [...currentPreviews, preview];
            onUpdate?.({ linkPreviews: updatedPreviews });
          }
        } finally {
          fetchingUrlsRef.current.delete(url);
        }
      }
    } finally {
      setIsLoadingPreview(false);
    }
  };

  if (isModal) {
    return (
      <motion.div
        layoutId={`note-${note.id}`}
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        style={note.color ? { backgroundColor: note.color } : style}
        className={`relative w-full max-w-lg h-[580px] max-h-[90vh] flex flex-col p-6 border border-border/80 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.28)] rounded-3xl pointer-events-auto ${
          note.color ? "" : "bg-card"
        } ${className}`}
      >
        <div className="flex flex-col gap-2.5 text-left shrink-0">
          <div className="flex items-start justify-between gap-2">
            <textarea
              ref={titleRef}
              rows={1}
              value={note.title}
              onChange={(e) =>
                onUpdate?.({
                  title: e.target.value,
                })
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  contentRef.current?.focus();
                }
              }}
              onPaste={handleModalPaste}
              placeholder="Note title..."
              style={note.textColor ? { color: note.textColor } : undefined}
              className="w-full resize-none overflow-hidden bg-transparent border-none outline-none text-lg font-semibold leading-snug break-words"
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href={`/notes/${note.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="shrink-0 rounded-lg transition-colors p-1.5 hover:bg-black/10 dark:hover:bg-white/10 text-muted-foreground hover:text-foreground"
                >
                  <Fullscreen size={16} />
                </Link>
              </TooltipTrigger>
              <TooltipContent>Open full page</TooltipContent>
            </Tooltip>
          </div>
          <NoteLabel note={note} variant="inline" />
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 pr-1 mt-4 custom-scrollbar">
          <div
            ref={contentRef}
            contentEditable
            suppressContentEditableWarning
            onPaste={handleModalPaste}
            onInput={(e) =>
              onUpdate?.({
                content: e.currentTarget.innerHTML,
              })
            }
            data-placeholder="Take a note..."
            style={note.textColor ? { color: note.textColor } : undefined}
            className="note-content text-sm whitespace-pre-wrap outline-none cursor-text empty:before:content-[attr(data-placeholder)] empty:before:text-muted-foreground/60 empty:before:pointer-events-none"
          />

          {isLoadingPreview && (
            <div className="mt-3 p-3 rounded-xl border border-border/60 bg-muted/20 flex items-center gap-2.5 animate-pulse">
              <Loader2
                size={16}
                className="animate-spin text-muted-foreground shrink-0"
              />
              <span className="text-xs text-muted-foreground">
                Loading link preview...
              </span>
            </div>
          )}

          {note.linkPreviews && note.linkPreviews.length > 0 && (
            <div className="mt-4 flex flex-col gap-2">
              {note.linkPreviews.map((preview) => (
                <LinkPreviewCard
                  key={preview.url}
                  preview={preview}
                  isLink={false}
                  onRemove={
                    onUpdate
                      ? () => {
                          const updated = (note.linkPreviews || []).filter(
                            (p) => p.url !== preview.url,
                          );
                          onUpdate({ linkPreviews: updated });
                        }
                      : undefined
                  }
                />
              ))}
            </div>
          )}

          {note.files && note.files.length > 0 && (
            <div className="mt-4 border-t pt-4">
              <h4 className="text-sm font-medium mb-2">
                Attached Files ({note.files.length})
              </h4>
              {note.files.some((f) => f.type.startsWith("image/")) && (
                <div className="flex flex-col gap-3 mb-3">
                  {note.files
                    .filter((f) => f.type.startsWith("image/"))
                    .map((file) => (
                      <ResizableNoteImage
                        key={file.id}
                        file={file}
                        onRemove={() => {
                          const updated = (note.files || []).filter(
                            (f) => f.id !== file.id,
                          );
                          onUpdate?.({ files: updated });
                        }}
                      />
                    ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {note.files
                  .filter((f) => !f.type.startsWith("image/"))
                  .map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs transition-colors"
                    >
                      <Paperclip size={14} className="text-muted-foreground" />
                      <span className="font-medium">{file.name}</span>
                      <a
                        href={file.url}
                        download={file.name}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-0.5 text-muted-foreground hover:text-foreground"
                        title="Download"
                      >
                        <Download size={12} />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = (note.files || []).filter(
                            (f) => f.id !== file.id,
                          );
                          onUpdate?.({ files: updated });
                        }}
                        className="p-0.5 text-muted-foreground hover:text-destructive cursor-pointer"
                        title="Remove"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {note.subNotes && note.subNotes.length > 0 && (
            <div className="mt-4 border-t pt-4">
              <h4 className="text-sm font-medium mb-2">
                Subnotes ({note.subNotes.length})
              </h4>
              <ul className="space-y-2">
                {note.subNotes.map((sub) => (
                  <li key={sub.id} className="text-sm bg-muted p-2 rounded-md">
                    <span className="font-medium">{sub.title}</span>
                    <div
                      className="note-content-compact text-xs text-muted-foreground mt-1 line-clamp-2"
                      dangerouslySetInnerHTML={{ __html: sub.content }}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-border shrink-0">
          <NoteToolbar
            note={note}
            onUpdate={onUpdate}
            onDelete={onDelete}
            onArchive={onArchive}
            contentRef={contentRef}
            isModal
          />

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-lg text-sm font-medium transition-colors bg-primary hover:bg-primary/90 text-primary-foreground h-10 px-4 py-2 border border-transparent cursor-pointer shrink-0"
            >
              Close
            </button>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <div
      onClick={isRestoring ? undefined : onClick}
      onPointerDown={isRestoring ? undefined : onPointerDown}
      style={{
        ...style,
        zIndex: isToolbarActive ? 100 : undefined,
      }}
      className={`relative group ${className} ${
        isToolbarActive ? "z-50" : "hover:z-40 z-10"
      }`}
    >
      <div
        className={`relative w-full h-full transition-all duration-200 ${
          disableLayoutAnimation ? "" : "hover:-translate-y-0.5"
        } ${
          isSelected
            ? "drop-shadow-[0_0_10px_rgba(187,220,18,0.45)]"
            : "hover:drop-shadow-[0_10px_24px_rgba(0,0,0,0.12)]"
        }`}
      >
        <motion.div
          layout={!disableLayoutAnimation}
          layoutId={disableLayoutAnimation ? undefined : `note-${note.id}`}
          className={`relative rounded-2xl border p-5 min-h-40 z-0 transition-colors shadow-[0_2px_10px_-4px_rgba(0,0,0,0.08)] dark:shadow-[0_6px_20px_-8px_rgba(0,0,0,0.45)] ${
            note.color
              ? "border-black/10 dark:border-white/15"
              : "border-border/80 bg-card hover:border-border"
          }`}
          style={note.color ? { backgroundColor: note.color } : undefined}
        >
          {isRestoring && (
            <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-2 rounded-2xl bg-background/75 backdrop-blur-xs pointer-events-auto">
              <Loader2 size={22} className="animate-spin text-foreground" />
              <span className="text-xs font-medium text-foreground">
                Restoring...
              </span>
            </div>
          )}
          {labelCount > 0 && labelCount <= 2 && <NoteLabel note={note} />}

          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href={`/notes/${note.id}`}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className={`absolute top-3 left-3 flex h-8 w-8 items-center justify-center rounded-full border border-border/60 bg-background/75 backdrop-blur-sm text-muted-foreground transition-all duration-200 hover:bg-background hover:text-foreground z-30 ${
                  isToolbarActive
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100"
                }`}
              >
                <Fullscreen size={15} />
              </Link>
            </TooltipTrigger>
            <TooltipContent>Open full page</TooltipContent>
          </Tooltip>

          <div
            className={`${
              labelCount > 2
                ? "mt-7"
                : labelCount > 0
                  ? "mt-9"
                  : "mt-6"
            } mb-12`}
          >
            {labelCount > 2 && (
              <NoteLabel note={note} variant="inline" className="mb-2.5" />
            )}
            <h3
              className={`text-base font-semibold leading-snug break-words transition-colors ${
                note.textColor
                  ? ""
                  : isToolbarActive
                    ? activeTitleClass
                    : textColor.title
              }`}
              style={note.textColor ? { color: note.textColor } : undefined}
            >
              {note.title}
            </h3>

            <div
              className={`note-content note-content-preview mt-2 text-sm leading-relaxed line-clamp-4 ${
                note.textColor ? "" : textColor.body
              }`}
              style={note.textColor ? { color: note.textColor } : undefined}
              dangerouslySetInnerHTML={{ __html: note.content }}
            />

            {note.linkPreviews && note.linkPreviews.length > 0 && (
              <div className="mt-3 flex flex-col gap-2">
                {note.linkPreviews.map((preview) => (
                  <LinkPreviewCard
                    key={preview.url}
                    preview={preview}
                    isLink={false}
                    onRemove={
                      onUpdate
                        ? () => {
                            const updated = (note.linkPreviews || []).filter(
                              (p) => p.url !== preview.url,
                            );
                            onUpdate({ linkPreviews: updated });
                          }
                        : undefined
                    }
                  />
                ))}
              </div>
            )}

            {note.files && note.files.length > 0 && (
              <div className="mt-3 flex flex-col gap-1.5">
                {note.files.some((f) => f.type.startsWith("image/")) && (
                  <div className="grid grid-cols-2 gap-1.5 mb-1">
                    {note.files
                      .filter((f) => f.type.startsWith("image/"))
                      .map((file) => (
                        <div
                          key={file.id}
                          className="relative rounded-lg overflow-hidden border border-border/80 bg-muted/30 aspect-video"
                        >
                          <img
                            src={file.url}
                            alt={file.name}
                            className="w-full h-full object-cover rounded-lg"
                          />
                        </div>
                      ))}
                  </div>
                )}
                {note.files
                  .filter((f) => !f.type.startsWith("image/"))
                  .map((file) => (
                    <div
                      key={file.id}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      className="flex items-center gap-1.5 px-4 py-4 rounded-lg border border-border bg-white/10 text-sm"
                    >
                      {getFileIcon(file.type, file.name)}
                      <span className="truncate flex-1 font-medium text-[11px]">
                        {file.name}
                      </span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {formatFileSize(file.size)}
                      </span>
                      <a
                        href={file.url}
                        download={file.name}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-0.5 text-muted-foreground hover:text-foreground"
                        title="Download"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Download size={10} />
                      </a>
                    </div>
                  ))}
              </div>
            )}

            {note.subNotes && note.subNotes.length > 0 && (
              <div className="mt-4 pt-3 border-t border-border flex items-center gap-1.5 text-xs text-muted-foreground">
                <ChevronRight size={12} />
                <span>
                  {note.subNotes.length} subnote
                  {note.subNotes.length > 1 ? "s" : ""}
                </span>
              </div>
            )}

            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className={`absolute bottom-3 left-3 transition-opacity z-40 ${
                isToolbarActive
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-100"
              }`}
            >
              <NoteToolbar
                note={note}
                onUpdate={onUpdate}
                onDelete={onDelete}
                onArchive={onArchive}
                onActionClick={() => onClick?.()}
                onMenuOpenChange={setIsMenuOpen}
                isModal={false}
              />
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

export { NoteCard as Note };
