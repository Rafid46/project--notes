"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { FileUp, AlertCircle, X } from "lucide-react";
import NoteModal from "@/features/notes/components/NoteModal";
import ArchiveBinModal from "@/features/notes/components/ArchiveBinModal";
import { useAutosave } from "@/features/notes/hooks/useAutosave";
import { useInfiniteNotes } from "@/features/notes/hooks/useNotes";
import { useAppUser } from "@/providers/UserProvider";
import LoginModal from "@/features/auth/components/LoginModal";

import NotesGrid from "./NotesGrid";
import CreateNotePopover from "../../notes/components/CreateNotePopover";
import type { NoteItem, ViewMode, Label } from "../types";

import { getSavedDefaultView, SETTINGS_CHANGE_EVENT } from "./SettingsModal";
import {
  addNoteToState,
  extractUrls,
  findNoteById,
  getActiveNote,
  updateNoteInState,
} from "@/features/notes/utils/link-preview";
import { processDroppedFiles } from "@/features/notes/utils/file-handler";

import Sidebar from "./sidebar";

import { useNoteModalStore } from "@/store/useNoteModalStore";

import Whiteboard from "@/features/whiteboard/components/whiteboard";
import AiChatDrawer from "@/features/ai/components/AiChatDrawer";
import {
  mapBackendNoteToNoteItem,
  type BackendNoteItem,
} from "@/features/notes/utils/note-content";
import Header from "./header";

export default function HomeClient() {
  const { isSignedIn } = useAppUser();
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [unfilteredNotesCount, setUnfilteredNotesCount] = useState(0);
  const [selectedNoteId, setSelectedNoteId] = useState<string>("note-1");
  const [selectedLabel, setSelectedLabel] = useState<Label | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("whiteboard");
  const [limitNotice, setLimitNotice] = useState<string | null>(null);
  const {
    isOpen: isNoteModalOpen,
    openNoteModal,
    closeNoteModal,
  } = useNoteModalStore();
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const dragCounterRef = useRef<number>(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [isBinOpen, setIsBinOpen] = useState(false);
  const [restoringNotes, setRestoringNotes] = useState<NoteItem[]>([]);

  useEffect(() => {
    const handleAiShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setIsAiChatOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleAiShortcut);
    return () => window.removeEventListener("keydown", handleAiShortcut);
  }, []);

  useEffect(() => {
    if (!limitNotice) return;
    const timer = setTimeout(() => {
      setLimitNotice(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [limitNotice]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const {
    data: notesData,
    isLoading: isNotesLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteNotes({
    keyword: debouncedQuery,
    limit: 15,
    enabled: Boolean(isSignedIn),
  });

  useEffect(() => {
    if (notesData?.pages) {
      const allFetchedNotes = notesData.pages.flatMap(
        (page) => page.notes as unknown as BackendNoteItem[],
      );
      setNotes(allFetchedNotes.map(mapBackendNoteToNoteItem));
      if (!debouncedQuery.trim()) {
        const total = notesData.pages[0]?.total;
        setUnfilteredNotesCount(
          typeof total === "number" ? total : allFetchedNotes.length,
        );
      }
    }
  }, [notesData, debouncedQuery]);

  const totalNotesCount = debouncedQuery.trim()
    ? unfilteredNotesCount
    : notes.length;

  useEffect(() => {
    const handleDragEnter = (e: DragEvent) => {
      if (!isSignedIn) return;
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
        dragCounterRef.current += 1;
        setIsDraggingOver(true);
      }
    };

    const handleDragOver = (e: DragEvent) => {
      if (!isSignedIn) return;
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
      }
    };

    const handleDragLeave = (e: DragEvent) => {
      if (!isSignedIn) return;
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
        dragCounterRef.current -= 1;
        if (dragCounterRef.current <= 0) {
          dragCounterRef.current = 0;
          setIsDraggingOver(false);
        }
      }
    };

    const handleDrop = async (e: DragEvent) => {
      if (!isSignedIn) return;
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        e.preventDefault();
        dragCounterRef.current = 0;
        setIsDraggingOver(false);

        if (totalNotesCount >= 5) {
          setLimitNotice("You can only post up to 5 notes for now.");
          return;
        }

        if (isNoteModalOpen) {
          closeNoteModal();
        }

        const { title, content, files } = await processDroppedFiles(
          e.dataTransfer.files,
        );
        setPopoverConfig({
          isOpen: true,
          parentId: null,
          anchorRect: null,
          initialTitle: title || "",
          initialContent: content || "",
          initialFiles: files,
        });
      }
    };

    window.addEventListener("dragenter", handleDragEnter);
    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("dragleave", handleDragLeave);
    window.addEventListener("drop", handleDrop);

    return () => {
      window.removeEventListener("dragenter", handleDragEnter);
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("dragleave", handleDragLeave);
      window.removeEventListener("drop", handleDrop);
    };
  }, [isNoteModalOpen, closeNoteModal, isSignedIn, totalNotesCount]);

  useEffect(() => {
    setViewMode(getSavedDefaultView());
    try {
      const nextView = sessionStorage.getItem(
        "project_notes_next_view",
      ) as ViewMode | null;
      if (nextView) {
        sessionStorage.removeItem("project_notes_next_view");
        setViewMode(nextView);
      }
      const nextAction = sessionStorage.getItem("project_notes_next_action");
      if (nextAction) {
        sessionStorage.removeItem("project_notes_next_action");
        if (nextAction === "ai-chat") setIsAiChatOpen(true);
        if (nextAction === "new-note") {
          setPopoverConfig({ isOpen: true, parentId: null, anchorRect: null });
        }
      }
    } catch {}
    const handleSettingsChange = () => {
      setViewMode(getSavedDefaultView());
    };
    window.addEventListener(SETTINGS_CHANGE_EVENT, handleSettingsChange);
    return () =>
      window.removeEventListener(SETTINGS_CHANGE_EVENT, handleSettingsChange);
  }, []);

  const [popoverConfig, setPopoverConfig] = useState<{
    isOpen: boolean;
    parentId: string | null;
    anchorRect: {
      top: number;
      left: number;
      right: number;
      bottom: number;
    } | null;
    initialTitle?: string;
    initialContent?: string;
    initialFiles?: NoteItem["files"];
    initialLabelId?: string;
    initialCategory?: string;
    initialLabels?: string[];
  }>({ isOpen: false, parentId: null, anchorRect: null });

  useEffect(() => {
    if (isNoteModalOpen && popoverConfig.isOpen) {
      setPopoverConfig((prev) => ({ ...prev, isOpen: false }));
    }
  }, [isNoteModalOpen, popoverConfig.isOpen]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (
        !isSignedIn ||
        totalNotesCount >= 5 ||
        popoverConfig.isOpen ||
        isNoteModalOpen ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable) ||
        (e.target instanceof HTMLElement &&
          e.target.closest('[role="dialog"]')) ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      ) {
        return;
      }

      if (/^[a-zA-Z0-9]$/.test(e.key)) {
        setPopoverConfig({
          isOpen: true,
          parentId: null,
          anchorRect: null,
          initialTitle: e.key,
        });
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [popoverConfig.isOpen, isNoteModalOpen, isSignedIn, totalNotesCount]);

  useEffect(() => {
    const handleGlobalPaste = async (e: ClipboardEvent) => {
      if (
        !isSignedIn ||
        popoverConfig.isOpen ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }

      if (e.clipboardData?.files && e.clipboardData.files.length > 0) {
        e.preventDefault();
        if (totalNotesCount >= 5) {
          setLimitNotice("You can only post up to 5 notes for now.");
          return;
        }
        if (isNoteModalOpen) {
          closeNoteModal();
        }
        const { title, content, files } = await processDroppedFiles(
          e.clipboardData.files,
        );
        setPopoverConfig({
          isOpen: true,
          parentId: null,
          anchorRect: null,
          initialTitle: title || "",
          initialContent: content || "",
          initialFiles: files,
        });
        return;
      }

      const text = e.clipboardData?.getData("text");
      if (!text) return;
      const urls = extractUrls(text);
      if (urls.length === 0) return;

      e.preventDefault();
      if (totalNotesCount >= 5) {
        setLimitNotice("You can only post up to 5 notes for now.");
        return;
      }
      if (isNoteModalOpen) {
        closeNoteModal();
      }
      setPopoverConfig({
        isOpen: true,
        parentId: null,
        anchorRect: null,
        initialTitle: "Web Link",
        initialContent: text,
        initialFiles: [],
      });
    };

    window.addEventListener("paste", handleGlobalPaste);
    return () => window.removeEventListener("paste", handleGlobalPaste);
  }, [
    popoverConfig.isOpen,
    isNoteModalOpen,
    closeNoteModal,
    isSignedIn,
    totalNotesCount,
  ]);

  const prevIsNoteModalOpen = useRef(isNoteModalOpen);
  useEffect(() => {
    if (prevIsNoteModalOpen.current && !isNoteModalOpen) {
      const note = getActiveNote(notes, selectedNoteId);
      if (
        note &&
        note.id.startsWith("temp-") &&
        !note.title.trim() &&
        !note.content.trim()
      ) {
        setNotes((prev) => {
          // Remove from parent subNotes if needed, or from main list
          const filterEmpty = (items: NoteItem[]): NoteItem[] => {
            return items
              .filter((n) => n.id !== note.id)
              .map((n) => ({
                ...n,
                subNotes: n.subNotes ? filterEmpty(n.subNotes) : undefined,
              }));
          };
          return filterEmpty(prev);
        });
      }
    }
    prevIsNoteModalOpen.current = isNoteModalOpen;
  }, [isNoteModalOpen, notes, selectedNoteId]);

  const handleUpdateNoteState = useCallback(
    (noteId: string, updates: Partial<NoteItem>) => {
      if (updates.id && noteId !== updates.id) {
        setSelectedNoteId((prev) => (prev === noteId ? updates.id! : prev));
        const modalState = useNoteModalStore.getState();
        if (modalState.selectedNoteId === noteId) {
          modalState.setSelectedNoteId(updates.id);
        }
      }
      setNotes((prev) => updateNoteInState(prev, noteId, updates));
    },
    [],
  );

  const { registerChange, restoreBackups } = useAutosave({
    onUpdateNoteState: handleUpdateNoteState,
  });

  useEffect(() => {
    restoreBackups();
  }, [restoreBackups]);

  const activeNote = getActiveNote(notes, selectedNoteId);

  const handleAddNote = (newNoteData: {
    title: string;
    content: string;
    color?: string;
    category?: string;
    labels?: string[];
    labelId?: string | null;
    parentId: string | null;
    linkPreviews?: NoteItem["linkPreviews"];
    files?: NoteItem["files"];
  }) => {
    if (totalNotesCount >= 5) {
      setLimitNotice("You can only post up to 5 notes for now.");
      return;
    }
    const tempId = `temp-${Date.now()}`;
    const newNote: NoteItem = {
      id: tempId,
      ...newNoteData,
    };
    setNotes((prev) => addNoteToState(prev, newNote));
    setUnfilteredNotesCount((c) => c + 1);
    registerChange(
      tempId,
      {
        title: newNoteData.title,
        content: newNoteData.content,
        category: newNoteData.category,
        labels: newNoteData.labels,
        labelId: newNoteData.labelId,
        background: newNoteData.color,
        attachments: newNoteData.files?.map((f) => ({
          fileName: f.name,
          mimeType: f.type,
          storageKey: f.url,
        })),
      },
      { isCreating: true, parentId: newNoteData.parentId },
    );
  };

  const handleDeleteNote = (noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    setUnfilteredNotesCount((c) => Math.max(0, c - 1));
    const modalState = useNoteModalStore.getState();
    if (modalState.selectedNoteId === noteId) {
      modalState.closeNoteModal();
    }
  };

  const handleArchiveNote = (noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    setUnfilteredNotesCount((c) => Math.max(0, c - 1));
    const modalState = useNoteModalStore.getState();
    if (modalState.selectedNoteId === noteId) {
      modalState.closeNoteModal();
    }
  };

  const handleUpdateNote = (noteId: string, updates: Partial<NoteItem>) => {
    const existing = findNoteById(notes, noteId);
    if (
      updates.title !== undefined ||
      updates.content !== undefined ||
      updates.labelId !== undefined ||
      updates.category !== undefined ||
      updates.labels !== undefined ||
      updates.color !== undefined ||
      updates.background !== undefined ||
      updates.files !== undefined
    ) {
      registerChange(noteId, {
        title: updates.title !== undefined ? updates.title : existing?.title,
        content:
          updates.content !== undefined ? updates.content : existing?.content,
        category:
          updates.category !== undefined
            ? updates.category
            : existing?.category,
        labelId:
          updates.labelId !== undefined ? updates.labelId : existing?.labelId,
        labels:
          updates.labels !== undefined ? updates.labels : existing?.labels,
        background:
          updates.color !== undefined
            ? updates.color
            : updates.background !== undefined
              ? updates.background
              : existing?.color,
        attachments:
          updates.files !== undefined
            ? updates.files.map((f) => ({
                fileName: f.name,
                mimeType: f.type,
                storageKey: f.url,
              }))
            : undefined,
      });
    }
    handleUpdateNoteState(noteId, updates);
  };

  const openPopover = (
    parentId: string | null,
    e: React.MouseEvent,
    labelId?: string,
    category?: string,
  ) => {
    if (isNoteModalOpen) return;
    if (totalNotesCount >= 5) {
      setLimitNotice("You can only post up to 5 notes for now.");
      return;
    }
    const target = e.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    setPopoverConfig({
      isOpen: true,
      parentId,
      anchorRect: rect,
      initialLabelId: labelId,
      initialCategory: category,
    });
  };

  const restoringNoteIds = useMemo(
    () => new Set(restoringNotes.map((n) => n.id)),
    [restoringNotes],
  );

  const handleRestoreStart = useCallback((note: NoteItem) => {
    setRestoringNotes((prev) =>
      prev.some((n) => n.id === note.id) ? prev : [note, ...prev],
    );
  }, []);

  const handleRestoreEnd = useCallback((noteId: string) => {
    setRestoringNotes((prev) => prev.filter((n) => n.id !== noteId));
  }, []);

  const displayedNotes = useMemo(() => {
    const merged = [
      ...restoringNotes.filter((rn) => !notes.some((n) => n.id === rn.id)),
      ...notes,
    ];
    if (!selectedLabel) return merged;
    const targetName = selectedLabel.name.toLowerCase();
    const targetId = selectedLabel.id;
    return merged.filter((note) => {
      const matchesLabelId = note.labelId === targetId;
      const matchesCategory = note.category?.toLowerCase() === targetName;
      const matchesLabelsArray = note.labels?.some(
        (l) => l.toLowerCase() === targetName || l === targetId,
      );
      const subNoteMatches = note.subNotes?.some(
        (sub) =>
          sub.labelId === targetId ||
          sub.category?.toLowerCase() === targetName ||
          sub.labels?.some(
            (l) => l.toLowerCase() === targetName || l === targetId,
          ),
      );
      return (
        matchesLabelId ||
        matchesCategory ||
        matchesLabelsArray ||
        subNoteMatches
      );
    });
  }, [notes, restoringNotes, selectedLabel]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-background text-foreground transition-colors duration-300">
      {isDraggingOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm pointer-events-none p-6">
          <div className="flex flex-col items-center justify-center w-full max-w-lg h-64 rounded-3xl border-2 border-dashed border-primary/60 bg-card/60 shadow-2xl p-6 text-center">
            <div className="p-4 rounded-full bg-primary/10 text-primary mb-3">
              <FileUp size={36} />
            </div>
            <h3 className="text-lg font-semibold text-foreground">
              Drop files here
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              Your note will be created automatically with the file content
            </p>
          </div>
        </div>
      )}
      <div className="absolute inset-0 h-full w-full">
        {viewMode === "whiteboard" ? (
          <Whiteboard
            notes={displayedNotes}
            isLoading={isNotesLoading}
            selectedNoteId={selectedNoteId}
            onSelectNote={(id) => {
              setSelectedNoteId(id);
              openNoteModal(id);
            }}
            onOpenAddNote={(e) =>
              openPopover(null, e, selectedLabel?.id, selectedLabel?.name)
            }
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
            onArchiveNote={handleArchiveNote}
            selectedLabel={selectedLabel}
            restoringNoteIds={restoringNoteIds}
          />
        ) : (
          <NotesGrid
            notes={displayedNotes}
            viewMode={viewMode}
            isLoading={isNotesLoading}
            isFetchingNextPage={isFetchingNextPage}
            onSelectNote={(id) => {
              setSelectedNoteId(id);
              openNoteModal(id);
            }}
            onOpenAddNote={(e) =>
              openPopover(null, e, selectedLabel?.id, selectedLabel?.name)
            }
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
            onArchiveNote={handleArchiveNote}
            onLoadMore={() => fetchNextPage()}
            hasMore={Boolean(hasNextPage && !isFetchingNextPage)}
            selectedLabel={selectedLabel}
            restoringNoteIds={restoringNoteIds}
          />
        )}
      </div>

      <Sidebar
        notes={notes}
        selectedNoteId={selectedNoteId}
        onSelectNote={(id) => {
          setSelectedNoteId(id);
          openNoteModal(id);
        }}
        onOpenAddSubnote={openPopover}
        onOpenAddNoteWithLabel={(labelId, labelName, e) =>
          openPopover(null, e, labelId, labelName)
        }
        selectedLabel={selectedLabel}
        onSelectLabel={setSelectedLabel}
        onOpenArchive={() => setIsArchiveOpen(true)}
        onOpenBin={() => setIsBinOpen(true)}
      />

      <Header
        currentView={viewMode}
        onSelectView={(mode) => setViewMode(mode)}
        activeNoteTitle={activeNote?.title}
        onOpenAddNote={(e) => openPopover(null, e)}
        onOpenAiChat={() => setIsAiChatOpen((prev) => !prev)}
        isAiChatOpen={isAiChatOpen}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        notesCount={totalNotesCount}
      />

      <AiChatDrawer
        isOpen={isAiChatOpen}
        onClose={() => setIsAiChatOpen(false)}
        notesCount={totalNotesCount}
        onNoteCreated={(createdNote) => {
          setNotes((prev) => [
            createdNote,
            ...prev.filter((n) => n.id !== createdNote.id),
          ]);
          setUnfilteredNotesCount((c) => c + 1);
        }}
        onOpenNote={(noteId) => {
          setSelectedNoteId(noteId);
          openNoteModal(noteId);
        }}
        onLimitReached={() => {
          setLimitNotice("You can only post up to 5 notes for now.");
        }}
      />

      <CreateNotePopover
        isOpen={popoverConfig.isOpen}
        onClose={() => setPopoverConfig((p) => ({ ...p, isOpen: false }))}
        onSave={handleAddNote}
        parentId={popoverConfig.parentId}
        anchorRect={popoverConfig.anchorRect}
        initialTitle={popoverConfig.initialTitle}
        initialContent={popoverConfig.initialContent}
        initialFiles={popoverConfig.initialFiles}
        initialLabelId={popoverConfig.initialLabelId}
        initialCategory={popoverConfig.initialCategory}
        initialLabels={popoverConfig.initialLabels}
      />

      <NoteModal
        note={activeNote}
        isOpen={isNoteModalOpen}
        onClose={() => closeNoteModal()}
        onUpdateNote={handleUpdateNote}
        onDeleteNote={handleDeleteNote}
        onArchiveNote={handleArchiveNote}
      />

      <ArchiveBinModal
        mode="archive"
        isOpen={isArchiveOpen}
        onClose={() => setIsArchiveOpen(false)}
        onRestoreStart={handleRestoreStart}
        onRestoreEnd={handleRestoreEnd}
      />

      <ArchiveBinModal
        mode="bin"
        isOpen={isBinOpen}
        onClose={() => setIsBinOpen(false)}
        onRestoreStart={handleRestoreStart}
        onRestoreEnd={handleRestoreEnd}
      />

      {limitNotice && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 rounded-2xl bg-destructive text-destructive-foreground px-4 py-2.5 shadow-lg border border-destructive/20 text-xs font-medium">
          <AlertCircle size={16} className="shrink-0" />
          <span>{limitNotice}</span>
          <button
            type="button"
            onClick={() => setLimitNotice(null)}
            className="ml-2 hover:opacity-75 transition-opacity cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {!isSignedIn && <LoginModal />}
    </main>
  );
}
