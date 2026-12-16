"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { ThinkingOrb } from "thinking-orbs";
import type { NoteItem, Label } from "@/features/home/types";
import EmptyNotesState from "@/features/home/components/EmptyNotesState";
import NoteCard from "@/features/notes/components/NoteCard";
import MiniMap from "@/components/common/MiniMap";
import {
  getSavedWhiteboardSettings,
  SETTINGS_CHANGE_EVENT,
  type WhiteboardControlSettings,
} from "@/features/home/components/SettingsModal";
import BottomToolbar, {
  COLOR_STORAGE_KEY,
  useCanvasColor,
} from "./BottomToolbar";
import { api } from "@/lib/axios";
import { NOTES } from "@/constants/api.constant";
import { useColorPickerStore } from "@/store/useColorPickerStore";

const POSITIONS_STORAGE_KEY = "project_notes_card_positions";

interface WhiteboardProps {
  notes?: NoteItem[];
  isLoading?: boolean;
  selectedNoteId?: string | null;
  onSelectNote?: (noteId: string) => void;
  onOpenAddNote?: (e: React.MouseEvent) => void;
  onUpdateNote?: (noteId: string, updates: Partial<NoteItem>) => void;
  onDeleteNote?: (noteId: string) => void;
  onArchiveNote?: (noteId: string) => void;
  selectedLabel?: Label | null;
  restoringNoteIds?: Set<string>;
}

interface DragCardState {
  id: string;
  startX: number;
  startY: number;
  initX: number;
  initY: number;
  currentX: number;
  currentY: number;
  moved: boolean;
  el: HTMLDivElement | null;
}

export default function Whiteboard({
  notes = [],
  isLoading = false,
  selectedNoteId,
  onSelectNote,
  onOpenAddNote,
  onUpdateNote,
  onDeleteNote,
  onArchiveNote,
  selectedLabel,
  restoringNoteIds,
}: WhiteboardProps) {
  const activeColorPickerNoteId = useColorPickerStore((s) => s.activeNoteId);
  const [canvasColor, setCanvasColor] = useCanvasColor(COLOR_STORAGE_KEY);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const [isPanning, setIsPanning] = useState(false);
  const [isTransforming, setIsTransforming] = useState(false);
  const transformTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const markTransforming = useCallback((duration = 150) => {
    setIsTransforming(true);
    if (transformTimeoutRef.current) {
      clearTimeout(transformTimeoutRef.current);
    }
    transformTimeoutRef.current = setTimeout(() => {
      setIsTransforming(false);
    }, duration);
  }, []);

  useEffect(() => {
    return () => {
      if (transformTimeoutRef.current) {
        clearTimeout(transformTimeoutRef.current);
      }
    };
  }, []);

  const [cardPositions, setCardPositions] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const cardPositionsRef = useRef<Record<string, { x: number; y: number }>>({});
  const cardElementsRef = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    cardPositionsRef.current = cardPositions;
  }, [cardPositions]);

  const [controlSettings, setControlSettings] =
    useState<WhiteboardControlSettings>(getSavedWhiteboardSettings);
  const controlSettingsRef = useRef<WhiteboardControlSettings>(controlSettings);
  useEffect(() => {
    controlSettingsRef.current = controlSettings;
  }, [controlSettings]);

  useEffect(() => {
    const handleSettingsChange = () => {
      setControlSettings(getSavedWhiteboardSettings());
    };
    window.addEventListener(SETTINGS_CHANGE_EVENT, handleSettingsChange);
    return () =>
      window.removeEventListener(SETTINGS_CHANGE_EVENT, handleSettingsChange);
  }, []);

  const containerRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const isSpacePressedRef = useRef(false);
  const isRightMouseDownRef = useRef(false);
  const isPanningRef = useRef(false);
  const panOriginRef = useRef<{
    startX: number;
    startY: number;
    initPanX: number;
    initPanY: number;
  } | null>(null);

  const dragCardRef = useRef<DragCardState | null>(null);
  const draggedRef = useRef(false);
  const dragTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dragTimeoutRef.current) {
        clearTimeout(dragTimeoutRef.current);
      }
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  const allNotes: NoteItem[] = [];
  notes.forEach((parent) => {
    allNotes.push(parent);
    if (parent.subNotes) {
      allNotes.push(...parent.subNotes);
    }
  });

  useEffect(() => {
    const savedPositions = localStorage.getItem(POSITIONS_STORAGE_KEY);
    let loaded: Record<string, { x: number; y: number }> = {};
    if (savedPositions) {
      try {
        loaded = JSON.parse(savedPositions);
      } catch {}
    }

    const initial: Record<string, { x: number; y: number }> = {
      ...cardPositionsRef.current,
      ...loaded,
    };
    let hasNewCards = false;

    const isSlotOccupied = (x: number, y: number) =>
      Object.values(initial).some(
        (pos) => Math.abs(pos.x - x) < 320 && Math.abs(pos.y - y) < 200,
      );

    notes.forEach((parent) => {
      if (!initial[parent.id]) {
        hasNewCards = true;
        if (
          typeof parent.boardX === "number" &&
          typeof parent.boardY === "number"
        ) {
          initial[parent.id] = { x: parent.boardX, y: parent.boardY };
        } else {
          let slotCol = 0;
          while (isSlotOccupied(340 + slotCol * 360, 120)) {
            slotCol++;
          }
          initial[parent.id] = { x: 340 + slotCol * 360, y: 120 };
        }
      }
      if (parent.subNotes && parent.subNotes.length > 0) {
        parent.subNotes.forEach((sub, subIdx) => {
          if (!initial[sub.id]) {
            hasNewCards = true;
            if (
              typeof sub.boardX === "number" &&
              typeof sub.boardY === "number"
            ) {
              initial[sub.id] = { x: sub.boardX, y: sub.boardY };
            } else {
              let subY = initial[parent.id].y + 240 + subIdx * 210;
              while (isSlotOccupied(initial[parent.id].x, subY)) {
                subY += 210;
              }
              initial[sub.id] = {
                x: initial[parent.id].x,
                y: subY,
              };
            }
          }
        });
      }
    });

    if (hasNewCards || Object.keys(cardPositionsRef.current).length === 0) {
      cardPositionsRef.current = initial;
      setCardPositions(initial);
    }
  }, [notes]);

  const handleZoomStep = (factor: number) => {
    markTransforming(200);
    const container = containerRef.current;
    const nextZoom = Math.min(3, Math.max(0.2, zoomRef.current * factor));
    const cx = container ? container.clientWidth / 2 : window.innerWidth / 2;
    const cy = container ? container.clientHeight / 2 : window.innerHeight / 2;
    const worldX = (cx - panRef.current.x) / zoomRef.current;
    const worldY = (cy - panRef.current.y) / zoomRef.current;
    const newPanX = cx - worldX * nextZoom;
    const newPanY = cy - worldY * nextZoom;
    setZoom(nextZoom);
    setPan({ x: newPanX, y: newPanY });
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      markTransforming(120);
      const settings = controlSettingsRef.current;
      const isRightClickHeld =
        (e.buttons & 2) === 2 || isRightMouseDownRef.current;
      const isZoomModifier =
        isRightClickHeld ||
        settings.wheelZoomMode === "direct" ||
        (settings.wheelZoomMode === "ctrl" && (e.ctrlKey || e.metaKey)) ||
        (settings.wheelZoomMode === "alt" && e.altKey);

      if (isZoomModifier) {
        const dir = settings.invertZoom ? -1 : 1;
        const zoomFactor = Math.exp(
          dir * -e.deltaY * 0.0025 * (settings.zoomStep / 1.2),
        );
        const nextZoom = Math.min(
          3,
          Math.max(0.2, zoomRef.current * zoomFactor),
        );
        const rect = container.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        const worldX = (mouseX - panRef.current.x) / zoomRef.current;
        const worldY = (mouseY - panRef.current.y) / zoomRef.current;
        const newPanX = mouseX - worldX * nextZoom;
        const newPanY = mouseY - worldY * nextZoom;
        setZoom(nextZoom);
        setPan({ x: newPanX, y: newPanY });
      } else {
        setPan((prev) => ({
          x: prev.x - e.deltaX,
          y: prev.y - e.deltaY,
        }));
      }
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      container.removeEventListener("wheel", handleWheel);
    };
  }, [markTransforming]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        (e.target === document.body || e.target === containerRef.current)
      ) {
        isSpacePressedRef.current = true;
      }
      if (e.ctrlKey || e.metaKey) {
        const step = controlSettingsRef.current.zoomStep;
        if (e.key === "=" || e.key === "+" || e.code === "NumpadAdd") {
          e.preventDefault();
          handleZoomStep(step);
        } else if (
          e.key === "-" ||
          e.key === "_" ||
          e.code === "NumpadSubtract"
        ) {
          e.preventDefault();
          handleZoomStep(1 / step);
        } else if (e.key === "0" || e.code === "Numpad0") {
          e.preventDefault();
          setZoom(1);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        isSpacePressedRef.current = false;
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button === 2) {
        isRightMouseDownRef.current = true;
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button === 2) {
        isRightMouseDownRef.current = false;
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (containerRef.current?.contains(e.target as Node)) {
        e.preventDefault();
      }
    };

    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("contextmenu", handleContextMenu);

    return () => {
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("contextmenu", handleContextMenu);
    };
  }, []);

  const isPanAction = (e: React.PointerEvent | PointerEvent) => {
    const trigger = controlSettingsRef.current.panTrigger;
    const isMiddle = e.button === 1 || (e.buttons & 4) === 4;
    const isSpace = isSpacePressedRef.current && (e.buttons & 1) === 1;
    const isRight = (e.buttons & 2) === 2 || isRightMouseDownRef.current;
    const isAlt = e.altKey && (e.buttons & 1) === 1;
    const isShift = e.shiftKey && (e.buttons & 1) === 1;
    const bothButtons = (e.buttons & 3) === 3;

    if (trigger === "space") return isSpace || bothButtons;
    if (trigger === "middle") return isMiddle;
    if (trigger === "right") return isRight;
    if (trigger === "alt") return isAlt;
    if (trigger === "shift") return isShift;
    return bothButtons || isMiddle || isSpace;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (isPanAction(e)) {
      if (dragCardRef.current) {
        dragCardRef.current = null;
        draggedRef.current = false;
      }
      isPanningRef.current = true;
      panOriginRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        initPanX: pan.x,
        initPanY: pan.y,
      };
      setIsPanning(true);
      e.preventDefault();
    }
  };

  const handleGlobalPointerMove = useCallback((e: PointerEvent) => {
    if (dragCardRef.current) {
      const dx = e.clientX - dragCardRef.current.startX;
      const dy = e.clientY - dragCardRef.current.startY;
      if (
        !dragCardRef.current.moved &&
        (Math.abs(dx) > 2 || Math.abs(dy) > 2)
      ) {
        dragCardRef.current.moved = true;
        draggedRef.current = true;
      }
      const newX = dragCardRef.current.initX + dx / zoomRef.current;
      const newY = dragCardRef.current.initY + dy / zoomRef.current;
      dragCardRef.current.currentX = newX;
      dragCardRef.current.currentY = newY;

      if (!rafIdRef.current) {
        rafIdRef.current = requestAnimationFrame(() => {
          rafIdRef.current = null;
          if (!dragCardRef.current) return;
          const el =
            dragCardRef.current.el ||
            cardElementsRef.current[dragCardRef.current.id];
          if (el) {
            el.style.left = `${dragCardRef.current.currentX}px`;
            el.style.top = `${dragCardRef.current.currentY}px`;
          }
        });
      }
      return;
    }

    if (isPanAction(e)) {
      if (!isPanningRef.current || !panOriginRef.current) {
        isPanningRef.current = true;
        panOriginRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          initPanX: panRef.current.x,
          initPanY: panRef.current.y,
        };
        setIsPanning(true);
      } else {
        const dx = e.clientX - panOriginRef.current.startX;
        const dy = e.clientY - panOriginRef.current.startY;
        setPan({
          x: panOriginRef.current.initPanX + dx,
          y: panOriginRef.current.initPanY + dy,
        });
      }
      e.preventDefault();
      return;
    }

    if (isPanningRef.current && !isPanAction(e)) {
      isPanningRef.current = false;
      panOriginRef.current = null;
      setIsPanning(false);
    }
  }, []);

  const handleGlobalPointerUp = useCallback(() => {
    isRightMouseDownRef.current = false;
    isPanningRef.current = false;
    panOriginRef.current = null;
    setIsPanning(false);
    document.body.style.userSelect = "";
    document.body.style.cursor = "";

    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (dragCardRef.current) {
      const {
        id: noteId,
        moved,
        initX,
        initY,
        currentX,
        currentY,
        el,
      } = dragCardRef.current;
      dragCardRef.current = null;

      if (el) {
        el.style.zIndex = "";
        el.style.transition = "";
      }

      if (moved) {
        draggedRef.current = true;
        if (dragTimeoutRef.current) {
          clearTimeout(dragTimeoutRef.current);
        }
        dragTimeoutRef.current = setTimeout(() => {
          draggedRef.current = false;
        }, 50);

        const finalX = Math.round(currentX);
        const finalY = Math.round(currentY);

        if (el) {
          el.style.left = `${finalX}px`;
          el.style.top = `${finalY}px`;
        }

        const updatedPositions = {
          ...cardPositionsRef.current,
          [noteId]: { x: finalX, y: finalY },
        };
        cardPositionsRef.current = updatedPositions;
        setCardPositions(updatedPositions);

        try {
          localStorage.setItem(
            POSITIONS_STORAGE_KEY,
            JSON.stringify(updatedPositions),
          );
        } catch {}

        if (Math.abs(finalX - initX) > 3 || Math.abs(finalY - initY) > 3) {
          api
            .put(NOTES.update(noteId), {
              boardX: finalX,
              boardY: finalY,
            })
            .catch(() => {});

          onUpdateNote?.(noteId, {
            boardX: finalX,
            boardY: finalY,
          });
        }
      }
    }
  }, [onUpdateNote]);

  useEffect(() => {
    window.addEventListener("pointermove", handleGlobalPointerMove, {
      passive: true,
    });
    window.addEventListener("pointerup", handleGlobalPointerUp);

    return () => {
      window.removeEventListener("pointermove", handleGlobalPointerMove);
      window.removeEventListener("pointerup", handleGlobalPointerUp);
    };
  }, [handleGlobalPointerMove, handleGlobalPointerUp]);

  const handleCardPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    noteId: string,
  ) => {
    if ((e.buttons & 3) === 3 || isSpacePressedRef.current || e.button !== 0) {
      return;
    }
    const target = e.target as HTMLElement;
    if (
      target.closest("button") ||
      target.closest("a") ||
      target.closest("input") ||
      target.closest("textarea") ||
      target.closest('[role="button"]')
    ) {
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    draggedRef.current = false;
    const pos = cardPositionsRef.current[noteId] || { x: 0, y: 0 };
    const el = cardElementsRef.current[noteId];
    if (el) {
      el.style.transition = "none";
      el.style.zIndex = "50";
    }
    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
    dragCardRef.current = {
      id: noteId,
      startX: e.clientX,
      startY: e.clientY,
      initX: pos.x,
      initY: pos.y,
      currentX: pos.x,
      currentY: pos.y,
      moved: false,
      el,
    };
  };

  const isDarkCanvas = canvasColor === "#18181b";
  const dotColor = isDarkCanvas
    ? "rgba(255, 255, 255, 0.15)"
    : "rgba(0, 0, 0, 0.08)";

  return (
    <div
      ref={containerRef}
      suppressHydrationWarning
      onPointerDown={handlePointerDown}
      className={`relative h-full w-full overflow-hidden select-none ${
        isPanning
          ? "cursor-grabbing"
          : isSpacePressedRef.current
            ? "cursor-grab"
            : "cursor-default"
      }`}
      style={{
        backgroundColor: canvasColor,
        backgroundImage: `radial-gradient(${dotColor} ${1.5 * zoom}px, transparent ${1.5 * zoom}px)`,
        backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
    >
      <div
        className="absolute left-0 top-0 pointer-events-none"
        style={{
          transform: `translate(${Math.round(pan.x)}px, ${Math.round(pan.y)}px)`,
        }}
      >
        <div className="relative" style={{ zoom }}>
          {allNotes.map((note, index) => {
            const parentIdx = notes.findIndex((p) => p.id === note.id);
            const pos =
              selectedLabel && parentIdx !== -1
                ? { x: 340 + parentIdx * 360, y: 120 }
                : cardPositions[note.id] || { x: 340 + index * 360, y: 120 };

            return (
              <div
                key={note.id}
                ref={(el) => {
                  cardElementsRef.current[note.id] = el;
                }}
                className={`absolute select-none ${
                  activeColorPickerNoteId === note.id
                    ? "z-50"
                    : "hover:z-30 z-10"
                }`}
                style={{
                  left: pos.x,
                  top: pos.y,
                  transition: selectedLabel
                    ? "left 250ms ease-out, top 250ms ease-out"
                    : "none",
                  zIndex: activeColorPickerNoteId === note.id ? 100 : undefined,
                }}
                onClickCapture={(e) => {
                  if (draggedRef.current) {
                    e.stopPropagation();
                  }
                }}
              >
                <NoteCard
                  note={note}
                  disableLayoutAnimation={true}
                  isRestoring={restoringNoteIds?.has(note.id)}
                  onClick={() => {
                    if (draggedRef.current) return;
                    onSelectNote?.(note.id);
                  }}
                  onPointerDown={(e) => handleCardPointerDown(e, note.id)}
                  onUpdate={(updates) => onUpdateNote?.(note.id, updates)}
                  onDelete={onDeleteNote}
                  onArchive={onArchiveNote}
                  className="w-80 pointer-events-auto cursor-grab active:cursor-grabbing select-none"
                />
              </div>
            );
          })}
        </div>
      </div>

      {isLoading && (
        <div className="absolute inset-0 pl-72 pt-16 flex items-center justify-center pointer-events-none z-20">
          <ThinkingOrb
            state="searching"
            size={64}
            theme={isDarkCanvas ? "dark" : "light"}
          />
        </div>
      )}

      {!isLoading && allNotes.length === 0 && (
        <div className="absolute inset-0 md:pl-72 lg:pl-0 flex items-center justify-center pointer-events-none z-20 p-6">
          <EmptyNotesState
            selectedLabel={selectedLabel}
            onGetStarted={onOpenAddNote}
          />
        </div>
      )}

      <MiniMap
        notes={allNotes}
        cardPositions={cardPositions}
        selectedNoteId={selectedNoteId}
        pan={pan}
        zoom={zoom}
        onPanChange={(newPan) => {
          markTransforming(120);
          setPan(newPan);
        }}
      />

      <BottomToolbar
        zoom={zoom}
        onZoomStep={handleZoomStep}
        onResetZoom={() => {
          markTransforming(200);
          setZoom(1);
        }}
        canvasColor={canvasColor}
        onCanvasColorChange={setCanvasColor}
      />
    </div>
  );
}
