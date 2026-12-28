"use client";

import { useState } from "react";
import { GripVertical } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { MoveButtons } from "@/components/admin/ui/move-buttons";
import { moveItem } from "./use-expanded-set";

/**
 * Reordering for a grid of collapsible cards: up/down arrows, a drag grip (arrow keys on the focused grip), and the card
 * as the drop target. Spread `card(id)` on the card (its className goes in by hand) and render `controls` in its header.
 */
export function useCardReorder<T extends { id: string }>(items: T[], onChange: (items: T[]) => void) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const move = (id: string, toIndex: number) => onChange(moveItem(items, id, toIndex));
  const indexOf = (id: string) => items.findIndex((i) => i.id === id);

  function card(id: string) {
    return {
      className: `${overId === id && dragId !== id ? "ring-2 ring-fg/60" : ""} ${dragId === id ? "opacity-50" : ""}`,
      "data-reorder-card": true,
      onDragOver: (e: React.DragEvent) => {
        if (dragId === null) return;
        e.preventDefault();
        setOverId(id);
      },
      onDrop: (e: React.DragEvent) => {
        if (dragId === null) return;
        // Without this, a drop onto a text field inside the card also types the dragged id into it.
        e.preventDefault();
        move(dragId, indexOf(id));
      },
    };
  }

  function controls(id: string, label: string) {
    const index = indexOf(id);
    return (
      <>
        <MoveButtons index={index} count={items.length} label={label} onMove={(d) => move(id, index + d)} />
        {/* Only the grip is draggable (not the whole card) so text selection inside inputs still works. */}
        <Tooltip label="Drag to move, or press the arrow keys">
          <div
            role="button"
            tabIndex={0}
            draggable
            aria-label={`Reorder ${label}. Drag, or use arrow keys.`}
            onDragStart={(e) => {
              setDragId(id);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", id);
              const el = e.currentTarget.closest("[data-reorder-card]");
              if (el) e.dataTransfer.setDragImage(el, 16, 16);
            }}
            onDragEnd={() => {
              setDragId(null);
              setOverId(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
                e.preventDefault();
                move(id, index - 1);
              } else if (e.key === "ArrowDown" || e.key === "ArrowRight") {
                e.preventDefault();
                move(id, index + 1);
              }
            }}
            className="flex h-11 w-7 shrink-0 cursor-grab items-center justify-center text-dim hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/70"
          >
            <GripVertical className="h-5 w-5" aria-hidden />
          </div>
        </Tooltip>
      </>
    );
  }

  return { card, controls };
}
