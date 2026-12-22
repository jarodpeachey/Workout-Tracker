import React, { useRef } from "react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";

/**
 * Drag-to-reorder list used across the app (day view, workout editor, format builder, guide).
 * Dragging starts from the grip handle only, so the page still scrolls normally on touch.
 * Keyboard: focus a handle, Space to pick up, ↑/↓ to move, Space to drop, Esc to cancel.
 *
 *   <SortableList ids={ids} onReorder={setIds} getLabel={(id) => name} locked={doneIds}>
 *     {(id, { itemProps, handle, dragging, locked }) => <li {...itemProps}>{handle} …</li>}
 *   </SortableList>
 *
 * `locked` ids can't be dragged, and nothing can be dropped onto them (so a locked
 * block at the top of the list stays put).
 *
 * `onGrab(id, handleEl)` runs the moment a handle is pressed (before the drag starts,
 * so the list can fold its cards first), and `onRelease()` when it's let go, dropped
 * or cancelled.
 */
const lockX = ({ transform }) => ({ ...transform, x: 0 });

export const DragHandle = ({ label, disabled, handleRef, ...props }) => (
  <button
    type="button"
    ref={handleRef}
    aria-label={label}
    disabled={disabled}
    onClick={(e) => e.stopPropagation()}
    className={`p-1.5 -ml-1.5 rounded-btn shrink-0 touch-none ${disabled ? "opacity-25 cursor-default" : "text-gray-dark hover:bg-gray-light cursor-grab active:cursor-grabbing"}`}
    {...props}
  >
    <GripVertical className="w-4 h-4" aria-hidden />
  </button>
);

const SortableItem = ({ id, locked, label, onGrab, children }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: locked });
  const itemProps = {
    ref: setNodeRef,
    "data-dragging": isDragging || undefined,
    style: {
      transform: CSS.Transform.toString(transform),
      transition,
      position: "relative",
      zIndex: isDragging ? 20 : undefined,
      boxShadow: isDragging ? "var(--card-shadow-lg, 0 18px 40px -12px rgb(0 0 0 / 0.5))" : undefined,
    },
  };
  const grabListeners = onGrab
    ? {
        ...listeners,
        onPointerDown: (e) => {
          onGrab(id, e.currentTarget);
          listeners?.onPointerDown?.(e);
        },
        onKeyDown: (e) => {
          if (e.key === " " || e.key === "Enter") onGrab(id, e.currentTarget);
          listeners?.onKeyDown?.(e);
        },
      }
    : listeners;
  const handle = locked ? (
    <DragHandle label={`${label} is locked in place`} disabled />
  ) : (
    <DragHandle label={`Reorder ${label}`} handleRef={setActivatorNodeRef} {...attributes} {...grabListeners} />
  );
  return children(id, { itemProps, handle, dragging: isDragging, locked });
};

const SortableList = ({ ids, onReorder, getLabel = (id) => String(id), locked = [], onGrab, onRelease, before = null, children }) => {
  const lockedSet = new Set(locked);
  const dragging = useRef(false);
  // Pressed a handle but let go without dragging: release too
  const grab = onGrab
    ? (id, el) => {
        onGrab(id, el);
        const up = () => setTimeout(() => !dragging.current && onRelease?.(), 0);
        window.addEventListener("pointerup", up, { once: true });
        window.addEventListener("pointercancel", up, { once: true });
      }
    : undefined;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const onDragEnd = ({ active, over }) => {
    dragging.current = false;
    onRelease?.();
    if (!over || active.id === over.id || lockedSet.has(over.id)) return;
    const from = ids.indexOf(active.id);
    const to = ids.indexOf(over.id);
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(ids, from, to));
  };

  const pos = (id) => ids.indexOf(id) + 1;
  const announcements = {
    onDragStart: ({ active }) => `Picked up ${getLabel(active.id)}. Position ${pos(active.id)} of ${ids.length}.`,
    onDragOver: ({ active, over }) => (over ? `${getLabel(active.id)} moved to position ${pos(over.id)} of ${ids.length}.` : `${getLabel(active.id)} is no longer over the list.`),
    onDragEnd: ({ active, over }) => (over ? `${getLabel(active.id)} dropped at position ${pos(over.id)} of ${ids.length}.` : `${getLabel(active.id)} dropped.`),
    onDragCancel: ({ active }) => `Reordering cancelled. ${getLabel(active.id)} returned to position ${pos(active.id)}.`,
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[lockX]}
      // Scroll the page only right at the top or bottom edge (not a fifth of the screen)
      autoScroll={{ threshold: { x: 0, y: 0.1 } }}
      onDragStart={() => (dragging.current = true)}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        dragging.current = false;
        onRelease?.();
      }}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: "To reorder, press Space to pick up, use the arrow keys to move, Space to drop, or Escape to cancel." },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {before}
        {ids.map((id) => (
          <SortableItem key={id} id={id} locked={lockedSet.has(id)} label={getLabel(id)} onGrab={grab}>
            {children}
          </SortableItem>
        ))}
      </SortableContext>
    </DndContext>
  );
};

export { arrayMove };
export default SortableList;
