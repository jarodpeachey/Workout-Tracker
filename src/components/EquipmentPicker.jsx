import React, { useEffect, useState } from "react";
import { EQUIPMENT_CHOICES } from "../lib/exerciseLibrary";

const CUSTOM = "__custom";

/**
 * Barbell, Dumbbell, Kettlebell, Cable, Bodyweight, or Custom (your own word, e.g.
 * "Machine" or "Landmine"). Barbell exercises get plate loading in the day view.
 * onChange(value) gets the equipment to save.
 */
const EquipmentPicker = ({ id, value, onChange }) => {
  const known = EQUIPMENT_CHOICES.includes(value);
  const [custom, setCustom] = useState(!known);
  const [text, setText] = useState(known ? "" : value || "");
  useEffect(() => {
    const k = EQUIPMENT_CHOICES.includes(value);
    setCustom(!k);
    if (!k) setText(value || "");
  }, [value]);

  const saveText = () => {
    const t = text.trim();
    if (t && t !== value) onChange(t);
  };

  return (
    <div>
      <label htmlFor={id} className="block mb-1">
        Equipment
      </label>
      <select
        id={id}
        value={custom ? CUSTOM : value}
        onChange={(e) => {
          if (e.target.value === CUSTOM) {
            setCustom(true);
            setText("");
          } else {
            setCustom(false);
            onChange(e.target.value);
          }
        }}
        className="w-full"
      >
        {EQUIPMENT_CHOICES.map((q) => (
          <option key={q}>{q}</option>
        ))}
        <option value={CUSTOM}>Custom…</option>
      </select>
      {custom && (
        <input
          aria-label="Custom equipment"
          value={text}
          maxLength={40}
          placeholder="e.g. Machine, Landmine, Bands"
          onChange={(e) => setText(e.target.value)}
          onBlur={saveText}
          onKeyDown={(e) => e.key === "Enter" && saveText()}
          className="w-full mt-2"
        />
      )}
    </div>
  );
};

export default EquipmentPicker;
