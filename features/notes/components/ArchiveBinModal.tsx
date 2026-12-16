"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  RotateCcw,
  Trash2,
  X,
  AlertTriangle,
  Fullscreen,
  Loader2,
  ChevronRight,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useArchivedNotes,
  useBinNotes,
  useArchiveNote,
  useDeleteNote,
  useRestoreNote,
  usePermanentDeleteNote,
  useEmptyBin,
} from "@/features/notes/hooks/useNotes";
import { getCardTextColor } from "@/features/notes/utils/utils";
import NoteLabel, { getNoteLabels } from "./NoteLabel";
import type { NoteItem } from "@/features/home/types";

interface ArchiveBinModalProps {
  mode: "archive" | "bin";
  isOpen: boolean;
  onClose: () => void;
  onRestoreStart?: (note: NoteItem) => void;
  onRestoreEnd?: (noteId: string) => void;
}

export default function ArchiveBinModal({
  mode,
  isOpen,
  onClose,
  onRestoreStart,
  onRestoreEnd,
}: ArchiveBinModalProps) {
  const isBin = mode === "bin";
  const [cols, setCols] = useState(2);
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);
  const [noteToPermanentDelete, setNoteToPermanentDelete] =
    useState<NoteItem | null>(null);
  const [pendingIds, setPendingIds] = useState<
    Record<string, "restore" | "delete" | "unarchive" | "bin">
  >({});

  useEffect(() => {
    const updateCols = () => {
      setCols(window.innerWidth >= 640 ? 2 : 1);
    };
    updateCols();
    window.addEventListener("resize", updateCols);
    return () => window.removeEventListener("resize", updateCols);
  }, []);

  const setPendingAction = (
    noteId: string,
    action: "restore" | "delete" | "unarchive" | "bin" | null,
  ) => {
    setPendingIds((prev) => {
      if (!action) {
        const next = { ...prev };
        delete next[noteId];
        return next;
      }
      return { ...prev, [noteId]: action };
    });
  };

  const { data: archivedNotes = [], isLoading: isArchivedLoading } =
    useArchivedNotes(isOpen && !isBin);
  const { data: binNotes = [], isLoading: isBinLoading } = useBinNotes(
    isOpen && isBin,
  );

  const archiveMutation = useArchiveNote();
  const moveToBinMutation = useDeleteNote();
  const restoreMutation = useRestoreNote();
  const permanentDeleteMutation = usePermanentDeleteNote();
  const emptyBinMutation = useEmptyBin();

  const notes = isBin ? binNotes : archivedNotes;
  const isLoading = isBin ? isBinLoading : isArchivedLoading;

  const handleUnarchive = async (note: NoteItem) => {
    setPendingAction(note.id, "unarchive");
    onRestoreStart?.(note);
    try {
      await archiveMutation.mutateAsync({ id: note.id, isArchived: false });
    } finally {
      setPendingAction(note.id, null);
      onRestoreEnd?.(note.id);
    }
  };

  const handleMoveToBin = async (noteId: string) => {
    setPendingAction(noteId, "bin");
    try {
      await moveToBinMutation.mutateAsync(noteId);
    } finally {
      setPendingAction(noteId, null);
    }
  };

  const handleRestore = async (note: NoteItem) => {
    setPendingAction(note.id, "restore");
    onRestoreStart?.(note);
    try {
      await restoreMutation.mutateAsync(note.id);
    } finally {
      setPendingAction(note.id, null);
      onRestoreEnd?.(note.id);
    }
  };

  const handleConfirmSingleDelete = async () => {
    if (!noteToPermanentDelete) return;
    const noteId = noteToPermanentDelete.id;
    setPendingAction(noteId, "delete");
    try {
      await permanentDeleteMutation.mutateAsync(noteId);
      setNoteToPermanentDelete(null);
    } finally {
      setPendingAction(noteId, null);
    }
  };

  const handleConfirmEmptyBin = async () => {
    await emptyBinMutation.mutateAsync();
    setConfirmEmptyOpen(false);
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-2xl max-h-[82vh] flex flex-col p-6 !rounded-3xl border border-border/80 bg-popover/95 backdrop-blur-md shadow-2xl overflow-hidden"
          overlayClassName="bg-black/35 !backdrop-blur-xs"
        >
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b border-border/60 shrink-0">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  isBin
                    ? "bg-destructive/15 text-destructive"
                    : "bg-[#BBDC12]/25 text-[#495a00] dark:text-[#BBDC12]"
                }`}
              >
                {isBin ? <Trash2 size={17} /> : <Archive size={17} />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <DialogTitle className="text-base font-semibold">
                    {isBin ? "Bin" : "Archive"}
                  </DialogTitle>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                    {notes.length}
                  </span>
                </div>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  {isBin
                    ? "Restore deleted notes or permanently remove them."
                    : "Notes stored out of your main workspace."}
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isBin && notes.length > 0 && (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setConfirmEmptyOpen(true)}
                  disabled={emptyBinMutation.isPending}
                  className="rounded-full text-xs font-semibold px-3.5 cursor-pointer"
                >
                  {emptyBinMutation.isPending ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Trash2 size={13} />
                  )}
                  <span>
                    {emptyBinMutation.isPending ? "Deleting..." : "Delete All"}
                  </span>
                </Button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
          </DialogHeader>

          <section className="flex-1 overflow-y-auto pr-1 py-2 sidebar-scrollbar min-h-[220px]">
            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-1">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-32 rounded-2xl border border-border/60 bg-muted/40 animate-pulse p-4"
                  />
                ))}
              </div>
            ) : notes.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 px-6 text-center rounded-2xl border border-dashed border-border/80 bg-secondary/20">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl mb-3 ${
                    isBin
                      ? "bg-destructive/10 text-destructive"
                      : "bg-[#BBDC12]/20 text-[#495a00] dark:text-[#BBDC12]"
                  }`}
                >
                  {isBin ? <Trash2 size={22} /> : <Archive size={22} />}
                </div>
                <h3 className="text-sm font-semibold text-foreground">
                  {isBin ? "Bin is empty" : "No archived notes"}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground max-w-xs leading-relaxed">
                  {isBin
                    ? "Deleted notes will appear here so you can restore or permanently delete them."
                    : "Archived notes will show up here whenever you archive a note."}
                </p>
              </div>
            ) : (
              <TooltipProvider delay={200}>
                {(() => {
                  const columns: NoteItem[][] = Array.from(
                    { length: cols },
                    () => [],
                  );
                  notes.forEach((note, index) => {
                    columns[index % cols].push(note);
                  });

                  return (
                    <div className="flex w-full gap-3 items-start">
                      {columns.map((col, colIndex) => (
                        <div
                          key={colIndex}
                          className="flex-1 flex flex-col gap-3 min-w-0"
                        >
                          {col.map((note) => {
                            const textColor = getCardTextColor(note.color);
                            const labelCount = getNoteLabels(note).length;
                            const pendingAction = pendingIds[note.id];
                            const isRestoringThis = pendingAction === "restore";
                            const isDeletingThis = pendingAction === "delete";
                            const isUnarchivingThis =
                              pendingAction === "unarchive";
                            const isMovingToBinThis = pendingAction === "bin";
                            const isCardBusy =
                              Boolean(pendingAction) ||
                              emptyBinMutation.isPending;

                            const cardBody = (
                              <>
                                {labelCount > 2 && (
                                  <NoteLabel
                                    note={note}
                                    variant="inline"
                                    className="mb-2.5"
                                  />
                                )}
                                <div className="flex items-start justify-between gap-2">
                                  <h3
                                    className={`text-base font-semibold leading-snug break-words ${
                                      note.textColor ? "" : textColor.title
                                    }`}
                                    style={
                                      note.textColor
                                        ? { color: note.textColor }
                                        : undefined
                                    }
                                  >
                                    {note.title || "Untitled"}
                                  </h3>
                                  {!isBin && (
                                    <span
                                      aria-hidden="true"
                                      className={`shrink-0 rounded-lg p-1 opacity-0 group-hover:opacity-100 transition-opacity ${
                                        note.color
                                          ? textColor.subtext
                                          : "text-muted-foreground"
                                      }`}
                                    >
                                      <Fullscreen size={14} />
                                    </span>
                                  )}
                                </div>

                                {note.content && (
                                  <div
                                    className={`note-content note-content-preview mt-2 text-sm leading-relaxed line-clamp-5 ${
                                      note.textColor ? "" : textColor.body
                                    }`}
                                    style={
                                      note.textColor
                                        ? { color: note.textColor }
                                        : undefined
                                    }
                                    dangerouslySetInnerHTML={{
                                      __html: note.content,
                                    }}
                                  />
                                )}

                                {note.files &&
                                  note.files.some((f) =>
                                    f.type.startsWith("image/"),
                                  ) && (
                                    <div className="mt-3 grid grid-cols-2 gap-1.5">
                                      {note.files
                                        .filter((f) =>
                                          f.type.startsWith("image/"),
                                        )
                                        .slice(0, 4)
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

                                {note.subNotes && note.subNotes.length > 0 && (
                                  <div
                                    className={`mt-3 pt-2.5 border-t border-black/10 dark:border-white/10 flex items-center gap-1.5 text-xs ${
                                      note.textColor ? "" : textColor.subtext
                                    }`}
                                  >
                                    <ChevronRight size={12} />
                                    <span>
                                      {note.subNotes.length} subnote
                                      {note.subNotes.length > 1 ? "s" : ""}
                                    </span>
                                  </div>
                                )}
                              </>
                            );

                            return (
                              <article
                                key={note.id}
                                style={
                                  note.color
                                    ? { backgroundColor: note.color }
                                    : undefined
                                }
                                className={`relative group flex flex-col justify-between rounded-2xl border p-5 transition-all ${
                                  note.color
                                    ? "border-black/10 dark:border-white/15"
                                    : "border-border/80 bg-card hover:border-border"
                                }`}
                              >
                                {labelCount > 0 && labelCount <= 2 && (
                                  <NoteLabel note={note} />
                                )}

                                <div
                                  className={
                                    labelCount > 0 && labelCount <= 2
                                      ? "mt-9"
                                      : ""
                                  }
                                >
                                  {isBin ? (
                                    <div>{cardBody}</div>
                                  ) : (
                                    <Link
                                      href={`/notes/${note.id}`}
                                      onClick={onClose}
                                      className="block cursor-pointer"
                                    >
                                      {cardBody}
                                    </Link>
                                  )}
                                </div>

                                <div className="mt-4 pt-2.5 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2">
                                  {isBin && note.deletedAt ? (
                                    <time
                                      dateTime={note.deletedAt}
                                      className={`text-[11px] ${
                                        note.textColor ? "" : textColor.subtext
                                      }`}
                                      style={
                                        note.textColor
                                          ? { color: note.textColor }
                                          : undefined
                                      }
                                    >
                                      {new Date(
                                        note.deletedAt,
                                      ).toLocaleDateString()}
                                    </time>
                                  ) : (
                                    <span
                                      className={`text-[11px] ${
                                        note.textColor ? "" : textColor.subtext
                                      }`}
                                      style={
                                        note.textColor
                                          ? { color: note.textColor }
                                          : undefined
                                      }
                                    >
                                      {isBin ? "In Bin" : "Archived"}
                                    </span>
                                  )}

                                  <div className="flex items-center gap-1.5">
                                    {isBin ? (
                                      <>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button
                                              type="button"
                                              variant="secondary"
                                              size="xs"
                                              onClick={() =>
                                                handleRestore(note)
                                              }
                                              disabled={isCardBusy}
                                              className={`rounded-full px-2.5 cursor-pointer ${
                                                note.color
                                                  ? "bg-black/80 text-white hover:bg-black dark:bg-zinc-900 dark:text-white dark:hover:bg-black"
                                                  : ""
                                              }`}
                                            >
                                              {isRestoringThis ? (
                                                <Loader2
                                                  size={12}
                                                  className="animate-spin"
                                                />
                                              ) : (
                                                <RotateCcw size={12} />
                                              )}
                                              <span>
                                                {isRestoringThis
                                                  ? "Restoring..."
                                                  : "Restore"}
                                              </span>
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            Restore note
                                          </TooltipContent>
                                        </Tooltip>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button
                                              type="button"
                                              variant="destructive"
                                              size="xs"
                                              onClick={() =>
                                                setNoteToPermanentDelete(note)
                                              }
                                              disabled={isCardBusy}
                                              className={`rounded-full px-2.5 cursor-pointer ${
                                                note.color
                                                  ? "bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:text-white dark:hover:bg-red-700"
                                                  : ""
                                              }`}
                                            >
                                              {isDeletingThis ? (
                                                <Loader2
                                                  size={12}
                                                  className="animate-spin"
                                                />
                                              ) : (
                                                <Trash2 size={12} />
                                              )}
                                              <span>
                                                {isDeletingThis
                                                  ? "Deleting..."
                                                  : "Delete"}
                                              </span>
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            Delete permanently
                                          </TooltipContent>
                                        </Tooltip>
                                      </>
                                    ) : (
                                      <>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button
                                              type="button"
                                              variant="secondary"
                                              size="xs"
                                              onClick={() =>
                                                handleUnarchive(note)
                                              }
                                              disabled={isCardBusy}
                                              className={`rounded-full px-2.5 cursor-pointer ${
                                                note.color
                                                  ? "bg-black/80 text-white hover:bg-black dark:bg-zinc-900 dark:text-white dark:hover:bg-black"
                                                  : ""
                                              }`}
                                            >
                                              {isUnarchivingThis ? (
                                                <Loader2
                                                  size={12}
                                                  className="animate-spin"
                                                />
                                              ) : (
                                                <ArchiveRestore size={12} />
                                              )}
                                              <span>
                                                {isUnarchivingThis
                                                  ? "Restoring..."
                                                  : "Unarchive"}
                                              </span>
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            Move back to notes
                                          </TooltipContent>
                                        </Tooltip>
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button
                                              type="button"
                                              variant="ghost"
                                              size="icon-xs"
                                              onClick={() =>
                                                handleMoveToBin(note.id)
                                              }
                                              disabled={isCardBusy}
                                              aria-label="Move to bin"
                                              className={`rounded-full cursor-pointer ${
                                                note.color
                                                  ? "bg-black/15 text-current hover:bg-red-600 hover:text-white"
                                                  : "text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                              }`}
                                            >
                                              {isMovingToBinThis ? (
                                                <Loader2
                                                  size={13}
                                                  className="animate-spin"
                                                />
                                              ) : (
                                                <Trash2 size={13} />
                                              )}
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            Move to bin
                                          </TooltipContent>
                                        </Tooltip>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </TooltipProvider>
            )}
          </section>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(noteToPermanentDelete)}
        onOpenChange={(open) => !open && setNoteToPermanentDelete(null)}
      >
        <DialogContent className="sm:max-w-[400px] !rounded-3xl">
          <DialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle size={18} />
              <DialogTitle>Delete permanently?</DialogTitle>
            </div>
            <DialogDescription>
              &ldquo;{noteToPermanentDelete?.title || "Untitled"}&rdquo; will be
              permanently removed and cannot be recovered.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4 flex gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setNoteToPermanentDelete(null)}
              disabled={permanentDeleteMutation.isPending}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmSingleDelete}
              disabled={permanentDeleteMutation.isPending}
              className="cursor-pointer"
            >
              {permanentDeleteMutation.isPending && (
                <Loader2 size={14} className="animate-spin" />
              )}
              <span>
                {permanentDeleteMutation.isPending
                  ? "Deleting..."
                  : "Delete Forever"}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmEmptyOpen} onOpenChange={setConfirmEmptyOpen}>
        <DialogContent className="sm:max-w-[400px] !rounded-3xl">
          <DialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle size={18} />
              <DialogTitle>Delete all notes in Bin?</DialogTitle>
            </div>
            <DialogDescription>
              All {notes.length} note{notes.length === 1 ? "" : "s"} in the Bin
              will be permanently deleted. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4 flex gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmEmptyOpen(false)}
              disabled={emptyBinMutation.isPending}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmEmptyBin}
              disabled={emptyBinMutation.isPending}
              className="cursor-pointer"
            >
              {emptyBinMutation.isPending && (
                <Loader2 size={14} className="animate-spin" />
              )}
              <span>
                {emptyBinMutation.isPending ? "Deleting..." : "Delete All"}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
