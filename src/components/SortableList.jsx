import React from "react";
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

const SortableItem = ({ id, locked, label, children }) => {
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
  const handle = locked ? (
    <DragHandle label={`${label} is locked in place`} disabled />
  ) : (
    <DragHandle label={`Reorder ${label}`} handleRef={setActivatorNodeRef} {...attributes} {...listeners} />
  );
  return children(id, { itemProps, handle, dragging: isDragging, locked });
};

const SortableList = ({ ids, onReorder, getLabel = (id) => String(id), locked = [], children }) => {
  const lockedSet = new Set(locked);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const onDragEnd = ({ active, over }) => {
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
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: "To reorder, press Space to pick up, use the arrow keys to move, Space to drop, or Escape to cancel." },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {ids.map((id) => (
          <SortableItem key={id} id={id} locked={lockedSet.has(id)} label={getLabel(id)}>
            {children}
          </SortableItem>
        ))}
      </SortableContext>
    </DndContext>
  );
};

export { arrayMove };
export default SortableList;
