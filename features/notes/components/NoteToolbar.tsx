"use client";

import { useState, useRef, useEffect } from "react";
import type { NoteItem, NoteFile } from "@/features/home/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tag,
  Palette,
  MoreVertical,
  Trash,
  Copy,
  Download,
  Bold,
  Italic,
  List,
  ListOrdered,
  Paperclip,
  Plus,
  Archive,
  Loader2,
} from "lucide-react";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import CustomColorPicker from "@/components/common/ColorPicker";
import { useLabels, useCreateLabel } from "@/features/notes/hooks/useLabels";
import { useArchiveNote, useDeleteNote } from "@/features/notes/hooks/useNotes";

const TEXT_COLORS: { label: string; value?: string; previewColor: string }[] = [
  { label: "Default", value: undefined, previewColor: "var(--card)" },
  { label: "Dark", value: "#09090b", previewColor: "#09090b" },
  { label: "Light", value: "#f8fafc", previewColor: "#f8fafc" },
  { label: "Blue", value: "#2563eb", previewColor: "#2563eb" },
  { label: "Purple", value: "#7c3aed", previewColor: "#7c3aed" },
  { label: "Emerald", value: "#059669", previewColor: "#059669" },
  { label: "Amber", value: "#d97706", previewColor: "#d97706" },
  { label: "Red", value: "#dc2626", previewColor: "#dc2626" },
];

interface ToolbarButtonConfig {
  label: string;
  icon: typeof Bold;
  format?: string;
}

const TOOLBAR_BUTTONS: {
  text: ToolbarButtonConfig[];
  lists: ToolbarButtonConfig[];
  actions: {
    attach: ToolbarButtonConfig;
    labels: ToolbarButtonConfig;
    color: ToolbarButtonConfig;
    more: ToolbarButtonConfig;
  };
  moreMenu: ToolbarButtonConfig[];
} = {
  text: [
    { label: "Bold", format: "bold", icon: Bold },
    { label: "Italic", format: "italic", icon: Italic },
  ],
  lists: [
    { label: "Bullet list", format: "insertUnorderedList", icon: List },
    { label: "Numbered list", format: "insertOrderedList", icon: ListOrdered },
  ],
  actions: {
    attach: { label: "Attach files", icon: Paperclip },
    labels: { label: "Labels", icon: Tag },
    color: { label: "Note color", icon: Palette },
    more: { label: "More options", icon: MoreVertical },
  },
  moreMenu: [
    { label: "Delete", icon: Trash },
    { label: "Copy", icon: Copy },
    { label: "Export", icon: Download },
  ],
};

export interface NoteToolbarProps {
  note: NoteItem;
  onUpdate?: (updates: Partial<NoteItem>) => void;
  onDelete?: (id: string) => void;
  onArchive?: (id: string) => void;
  contentRef?: React.RefObject<HTMLDivElement | null>;
  onActionClick?: (action: string) => void;
  className?: string;
  isModal?: boolean;
  onMenuOpenChange?: (isOpen: boolean) => void;
}

export default function NoteToolbar({
  note,
  onUpdate,
  onDelete,
  onArchive,
  contentRef,
  onActionClick,
  className = "",
  isModal = false,
  onMenuOpenChange,
}: NoteToolbarProps) {
  const showFormatting = isModal || Boolean(contentRef);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isLabelDropdownOpen, setIsLabelDropdownOpen] = useState(false);
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const [isTextColorOpen, setIsTextColorOpen] = useState(false);
  const { data: serverLabels = [] } = useLabels();
  const createLabelMutation = useCreateLabel();
  const archiveNoteMutation = useArchiveNote();
  const deleteNoteMutation = useDeleteNote();
  const [newLabel, setNewLabel] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isAnyMenuOpen =
    isDropdownOpen ||
    isLabelDropdownOpen ||
    isColorPickerOpen ||
    isTextColorOpen;

  useEffect(() => {
    onMenuOpenChange?.(isAnyMenuOpen);
  }, [isAnyMenuOpen, onMenuOpenChange]);

  const handleArchive = () => {
    if (note.id.startsWith("temp-")) {
      setIsArchiveDialogOpen(false);
      return;
    }
    archiveNoteMutation.mutate(
      { id: note.id, isArchived: true },
      {
        onSuccess: () => {
          onArchive?.(note.id);
          setIsArchiveDialogOpen(false);
        },
        onError: () => {
          setIsArchiveDialogOpen(false);
        },
      },
    );
  };

  const handleDelete = () => {
    if (note.id.startsWith("temp-")) {
      onDelete?.(note.id);
      setIsDeleteDialogOpen(false);
      return;
    }
    deleteNoteMutation.mutate(note.id, {
      onSuccess: () => {
        onDelete?.(note.id);
        setIsDeleteDialogOpen(false);
      },
      onError: () => {
        onDelete?.(note.id);
        setIsDeleteDialogOpen(false);
      },
    });
  };

  const activeLabels = Array.from(
    new Set(
      [
        ...(note.labels || []),
        ...(note.category ? [note.category] : []),
      ].filter(Boolean),
    ),
  );

  const handleToggleLabel = (labelName: string, labelId: string) => {
    const exists = activeLabels.includes(labelName);
    const nextLabels = exists
      ? activeLabels.filter((l) => l !== labelName)
      : [...activeLabels, labelName];

    onUpdate?.({
      title: note.title,
      content: contentRef?.current
        ? contentRef.current.innerHTML
        : note.content,
      labels: nextLabels,
      category: nextLabels[0] || null,
      labelId:
        nextLabels.length > 0
          ? serverLabels.find((l) => l.name === nextLabels[0])?.id || labelId
          : null,
    });
  };

  const handleAddLabel = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const currentContent = contentRef?.current
      ? contentRef.current.innerHTML
      : note.content;

    const existingLabel = serverLabels.find(
      (l) => l.name.toLowerCase() === trimmed.toLowerCase(),
    );

    if (!existingLabel) {
      createLabelMutation.mutate(
        { name: trimmed },
        {
          onSuccess: (data) => {
            const createdLabel = data.label || data;
            const nextLabels = Array.from(new Set([...activeLabels, trimmed]));
            onUpdate?.({
              title: note.title,
              content: currentContent,
              labels: nextLabels,
              category: nextLabels[0] || null,
              labelId: createdLabel.id || null,
            });
            setNewLabel("");
          },
        },
      );
    } else {
      const nextLabels = Array.from(
        new Set([...activeLabels, existingLabel.name]),
      );
      onUpdate?.({
        title: note.title,
        content: currentContent,
        labels: nextLabels,
        category: nextLabels[0] || null,
        labelId: existingLabel.id,
      });
      setNewLabel("");
    }
  };

  const handleTextColorChange = (color?: string) => {
    if (contentRef?.current) {
      const selection = window.getSelection();
      if (
        selection &&
        !selection.isCollapsed &&
        contentRef.current.contains(selection.anchorNode)
      ) {
        document.execCommand("foreColor", false, color || "inherit");
        onUpdate?.({ content: contentRef.current.innerHTML });
        return;
      }
    }
    onUpdate?.({ textColor: color });
  };

  const applyFormat = (command: string) => {
    if (contentRef?.current) {
      if (
        document.activeElement !== contentRef.current &&
        !contentRef.current.contains(document.activeElement)
      ) {
        contentRef.current.focus();
      }
      document.execCommand(command, false);
      onUpdate?.({ content: contentRef.current.innerHTML });
    }
    onActionClick?.(command);
  };

  const renderFormatButton = (btn: ToolbarButtonConfig) => {
    const Icon = btn.icon;
    return (
      <Tooltip key={btn.format}>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={btn.label}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (btn.format) applyFormat(btn.format);
            }}
            className="p-2 text-white/80 hover:text-foreground hover:bg-muted rounded-full transition-colors outline-none cursor-pointer"
          >
            <Icon size={14} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">{btn.label}</TooltipContent>
      </Tooltip>
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    const filesArray = Array.from(selectedFiles);
    const newFiles: NoteFile[] = [];
    let processedCount = 0;

    filesArray.forEach((file) => {
      const fileId = `file-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const reader = new FileReader();

      reader.onload = () => {
        newFiles.push({
          id: fileId,
          name: file.name,
          size: file.size,
          type: file.type || "application/octet-stream",
          url:
            typeof reader.result === "string"
              ? reader.result
              : URL.createObjectURL(file),
        });
        processedCount++;
        if (processedCount === filesArray.length) {
          onUpdate?.({
            files: [...(note.files || []), ...newFiles],
          });
        }
      };

      reader.onerror = () => {
        newFiles.push({
          id: fileId,
          name: file.name,
          size: file.size,
          type: file.type || "application/octet-stream",
          url: URL.createObjectURL(file),
        });
        processedCount++;
        if (processedCount === filesArray.length) {
          onUpdate?.({
            files: [...(note.files || []), ...newFiles],
          });
        }
      };

      if (file.size < 10 * 1024 * 1024) {
        reader.readAsDataURL(file);
      } else {
        newFiles.push({
          id: fileId,
          name: file.name,
          size: file.size,
          type: file.type || "application/octet-stream",
          url: URL.createObjectURL(file),
        });
        processedCount++;
        if (processedCount === filesArray.length) {
          onUpdate?.({
            files: [...(note.files || []), ...newFiles],
          });
        }
      }
    });

    e.target.value = "";
  };

  return (
    <TooltipProvider delay={200}>
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className={`flex items-center gap-0.5 bg-white/10 backdrop-blur-md shadow-md border border-border rounded-full p-1 z-40 ${className}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileUpload}
          className="hidden"
        />

        {showFormatting && (
          <>
            {TOOLBAR_BUTTONS.text.map(renderFormatButton)}

            <DropdownMenu
              open={isTextColorOpen}
              onOpenChange={setIsTextColorOpen}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`p-2 rounded-full transition-colors cursor-pointer outline-none ${
                      isTextColorOpen
                        ? "bg-muted text-foreground"
                        : "text-white/90 hover:text-foreground hover:bg-muted"
                    }`}
                    aria-label="Text color"
                  >
                    <div className="relative flex flex-col items-center justify-center w-3.5 h-3.5">
                      <span className="text-xs font-bold leading-none">A</span>
                      <span
                        className="w-3 h-[2px] rounded-full mt-0.5"
                        style={{
                          backgroundColor: note.textColor || "currentColor",
                        }}
                      />
                    </div>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="top">Text color</TooltipContent>
              </Tooltip>
              <DropdownMenuContent
                side="bottom"
                align="start"
                className="p-2.5 flex flex-col gap-2 rounded-2xl shadow-xl w-auto min-w-[200px]"
              >
                <div className="text-[11px] font-semibold text-white/80 px-0.5">
                  Text Color
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {TEXT_COLORS.map((c) => (
                    <Tooltip key={c.label}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTextColorChange(c.value);
                            setIsTextColorOpen(false);
                          }}
                          className={`w-6 h-6 rounded-full border transition-all hover:scale-110 flex items-center justify-center cursor-pointer ${
                            (note.textColor || "") === (c.value || "")
                              ? "border border-primary"
                              : "border-border/80"
                          }`}
                          style={{ backgroundColor: c.previewColor }}
                        >
                          {!c.value && (
                            <span className="text-[10px] font-bold text-foreground">
                              A
                            </span>
                          )}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{c.label}</TooltipContent>
                    </Tooltip>
                  ))}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <label
                        onClick={(e) => e.stopPropagation()}
                        className="relative w-6 h-6 rounded-full border border-border/80 flex items-center justify-center cursor-pointer hover:scale-110 transition-transform overflow-hidden hover:bg-muted"
                      >
                        <Palette
                          size={13}
                          className="text-muted-foreground pointer-events-none"
                        />
                        <input
                          type="color"
                          value={note.textColor || "#000000"}
                          onChange={(e) => {
                            handleTextColorChange(e.target.value);
                          }}
                          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                        />
                      </label>
                    </TooltipTrigger>
                    <TooltipContent>Custom color</TooltipContent>
                  </Tooltip>
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            {TOOLBAR_BUTTONS.lists.map(renderFormatButton)}

            <div className="w-[1px] h-3.5 bg-border mx-0.5" />
          </>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Attach files"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="p-2 text-white/80 hover:text-foreground hover:bg-muted rounded-full transition-colors outline-none cursor-pointer"
            >
              <Paperclip size={14} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">Attach files</TooltipContent>
        </Tooltip>

        <div className="w-[1px] h-3.5 bg-border mx-0.5" />

        <DropdownMenu
          open={isLabelDropdownOpen}
          onOpenChange={setIsLabelDropdownOpen}
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className={`p-2 rounded-full transition-colors cursor-pointer outline-none ${
                  isLabelDropdownOpen
                    ? "bg-muted text-foreground"
                    : "text-white/90 hover:text-foreground hover:bg-muted"
                }`}
                aria-label="Labels"
              >
                <Tag size={14} />
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="top">Labels</TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            side="bottom"
            align="start"
            className="w-76 p-0 flex flex-col overflow-hidden rounded-2xl"
          >
            <div className="px-4 py-2 pt-4 text-xs font-semibold text-white/80 border-b border-border shrink-0 flex items-center justify-between">
              <span>Labels</span>
              {activeLabels.length > 0 && (
                <span className="text-[11px] font-normal text-white/80">
                  {activeLabels.length} selected
                </span>
              )}
            </div>
            <div className="max-h-48 overflow-y-auto py-1">
              {serverLabels.length === 0 ? (
                <div className="px-4 py-3 text-xs text-white/80 text-center">
                  No labels yet
                </div>
              ) : (
                serverLabels.map((label) => {
                  const isChecked = activeLabels.includes(label.name);
                  return (
                    <div
                      key={label.id}
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleLabel(label.name, label.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          handleToggleLabel(label.name, label.id);
                        }
                      }}
                      className="cursor-pointer w-full flex items-center justify-between px-4 py-1.5 text-sm hover:bg-muted transition-colors outline-none select-none"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="rounded border-border text-primary focus:ring-primary pointer-events-none h-3.5 w-3.5"
                        />
                        <span className="truncate text-foreground">
                          {label.name}
                        </span>
                      </div>
                      {isChecked && (
                        <div className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
                      )}
                    </div>
                  );
                })
              )}
            </div>
            <div className="p-2 border-t border-border shrink-0 bg-muted/30">
              <div className="relative flex items-center w-full">
                <input
                  type="text"
                  placeholder="New label..."
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter" && newLabel.trim()) {
                      e.preventDefault();
                      handleAddLabel(newLabel);
                    }
                  }}
                  className="w-full bg-background border border-border rounded-full pl-4 pr-24 py-2 text-sm outline-none text-foreground focus:border-blue-500 transition-colors"
                />
                <button
                  type="button"
                  disabled={createLabelMutation.isPending || !newLabel.trim()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (newLabel.trim()) {
                      handleAddLabel(newLabel);
                    }
                  }}
                  className="absolute right-1.5 flex items-center justify-center gap-1 bg-primary text-primary-foreground px-3.5 py-1.5 rounded-full hover:opacity-80 transition-opacity disabled:opacity-50 cursor-pointer text-xs font-medium outline-none"
                >
                  <Plus size={14} />
                  Create
                </button>
              </div>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <Tooltip open={isColorPickerOpen ? false : undefined}>
          <TooltipTrigger asChild>
            <span className="inline-flex">
              <CustomColorPicker
                noteId={note.id}
                value={note.color || "#ffffff"}
                onChange={(newColor) => onUpdate?.({ color: newColor })}
                onOpenChange={setIsColorPickerOpen}
                placement="bottom"
                align="start"
                className="flex items-center justify-center"
              >
                <button
                  type="button"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`p-2 rounded-full transition-colors cursor-pointer outline-none ${
                    isColorPickerOpen
                      ? "bg-muted text-foreground"
                      : "text-white/90 hover:text-foreground hover:bg-muted"
                  }`}
                  aria-label="Change card color"
                >
                  <Palette size={14} />
                </button>
              </CustomColorPicker>
            </span>
          </TooltipTrigger>
          <TooltipContent side="top">Add color</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Archive note"
              disabled={archiveNoteMutation.isPending || note.id.startsWith("temp-")}
              onClick={(e) => {
                e.stopPropagation();
                setIsArchiveDialogOpen(true);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="p-2 text-white/80 hover:text-foreground hover:bg-muted rounded-full transition-colors outline-none cursor-pointer disabled:opacity-50"
            >
              <Archive size={14} />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">Archive</TooltipContent>
        </Tooltip>

        <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className={`p-2 rounded-full transition-colors outline-none cursor-pointer ${
                  isDropdownOpen
                    ? "bg-muted text-foreground"
                    : "text-white/80 hover:text-foreground hover:bg-muted"
                }`}
                aria-label="More options"
              >
                <MoreVertical size={14} />
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="top">More options</TooltipContent>
          </Tooltip>

          <DropdownMenuContent
            side="bottom"
            align="start"
            className="w-36 py-1"
          >
            {TOOLBAR_BUTTONS.moreMenu.map((item) => {
              const Icon = item.icon;
              return (
                <DropdownMenuItem
                  key={item.label}
                  className="cursor-pointer flex items-center gap-2 px-3 py-2 text-sm text-foreground focus:text-foreground not-data-[variant=destructive]:focus:**:text-foreground"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsDropdownOpen(false);
                    if (item.label === "Delete") {
                      setIsDeleteDialogOpen(true);
                    } else if (item.label === "Copy") {
                      const plainText =
                        `${note.title || ""}\n\n${(contentRef?.current?.innerText || note.content || "").replace(/<[^>]+>/g, "")}`.trim();
                      navigator.clipboard.writeText(plainText);
                    } else if (item.label === "Export") {
                      const plainText =
                        `${note.title || ""}\n\n${(contentRef?.current?.innerText || note.content || "").replace(/<[^>]+>/g, "")}`.trim();
                      const blob = new Blob([plainText], {
                        type: "text/plain;charset=utf-8",
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `${note.title || "note"}.txt`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }
                  }}
                >
                  <Icon size={14} className="text-foreground shrink-0" />
                  <span className="text-foreground">{item.label}</span>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        <Dialog open={isArchiveDialogOpen} onOpenChange={setIsArchiveDialogOpen}>
          <DialogContent
            className="sm:max-w-[400px]"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <DialogHeader>
              <DialogTitle>Archive note?</DialogTitle>
              <DialogDescription>
                This note will be moved to Archive and hidden from your main
                workspace. You can unarchive it anytime.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-4 flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsArchiveDialogOpen(false);
                }}
                disabled={archiveNoteMutation.isPending}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleArchive();
                }}
                disabled={archiveNoteMutation.isPending}
                className="cursor-pointer"
              >
                {archiveNoteMutation.isPending && (
                  <Loader2 size={14} className="animate-spin" />
                )}
                <span>
                  {archiveNoteMutation.isPending ? "Archiving..." : "Archive"}
                </span>
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <DialogContent
            className="sm:max-w-[400px]"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <DialogHeader>
              <DialogTitle>Move note to Bin?</DialogTitle>
              <DialogDescription>
                This note will be moved to the Bin where you can restore it or
                permanently delete it.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-4 flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsDeleteDialogOpen(false);
                }}
                disabled={deleteNoteMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete();
                }}
                disabled={deleteNoteMutation.isPending}
              >
                {deleteNoteMutation.isPending ? "Deleting..." : "Delete"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}
