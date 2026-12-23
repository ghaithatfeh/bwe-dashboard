import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "react-i18next";

interface EditableNumberProps {
  /** Null shows the input right away. */
  value: number | null;
  display: string;
  /** Accessible name, also the tooltip of the clickable value. */
  label: string;
  min: number;
  max?: number;
  step: number;
  placeholder?: string;
  /** Resolves to whether the value was saved. */
  onSave: (value: number) => Promise<boolean>;
}

/** A number that turns into a small form when clicked. */
export function EditableNumber({ value, display, label, min, max, step, placeholder, onSave }: EditableNumberProps) {
  const { t } = useTranslation();
  // As typed; null while not editing.
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (value != null && draft === null) {
    return (
      <button type="button" className="hover:underline" title={label} onClick={() => setDraft(String(value))}>
        {display}
      </button>
    );
  }

  const save = async () => {
    const parsed = parseFloat(draft ?? "");
    if (!Number.isFinite(parsed)) return;
    if (parsed === value) {
      setDraft(null);
      return;
    }
    setSaving(true);
    const ok = await onSave(parsed);
    setSaving(false);
    if (ok) setDraft(null);
  };

  return (
    // The browser enforces min, max and step before the form submits.
    <form
      className="flex items-center justify-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Input
        type="number"
        required
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        aria-label={label}
        className="h-8 w-24"
        value={draft ?? ""}
        onChange={(e) => setDraft(e.target.value)}
      />
      <Button type="submit" size="sm" disabled={!draft || saving}>
        {t("common.save")}
      </Button>
    </form>
  );
}
