"use client";

import { CalendarPlus } from "lucide-react";
import { Dialog } from "@/components/console/Dialog";
import DateField from "@/components/console/DateField";
import Switch from "@/components/console/Switch";
import { Field, btn, cx, field } from "@/components/console/ui";
import {
  CALENDAR_CATEGORIES,
  CALENDAR_FROM,
  CALENDAR_TO,
  type CalendarCategory,
  type CalendarEventView,
} from "@/lib/calendarEvents";

/** مسوّدةُ مناسبةٍ في نافذة الإضافة والتعديل — للطرفين. */
export type EventDraft = {
  id: string | null;
  title: string;
  description: string;
  startsOn: string;
  endsOn: string;
  category: CalendarCategory;
  approximate: boolean;
};

export function emptyDraft(day: string, category: CalendarCategory = "OTHER"): EventDraft {
  return { id: null, title: "", description: "", startsOn: day, endsOn: "", category, approximate: false };
}

export function draftOf(e: CalendarEventView): EventDraft {
  return {
    id: e.id,
    title: e.title,
    description: e.description ?? "",
    startsOn: e.startsOn,
    endsOn: e.endsOn ?? "",
    category: e.category,
    approximate: e.approximate,
  };
}

export function inputOf(d: EventDraft) {
  return {
    title: d.title,
    description: d.description,
    startsOn: d.startsOn,
    endsOn: d.endsOn || null,
    category: d.category,
    approximate: d.approximate,
  };
}

export default function EventFormDialog({
  draft,
  onChange,
  onClose,
  onSave,
  saving,
  showCategory,
}: {
  draft: EventDraft;
  onChange: (next: EventDraft) => void;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
  /** زادٌ تختار التصنيف؛ ومناسبةُ الجمعية تصنيفُها «مناسبات الجمعية» ثابتاً. */
  showCategory: boolean;
}) {
  const set = <K extends keyof EventDraft>(key: K, value: EventDraft[K]) => onChange({ ...draft, [key]: value });
  return (
    <Dialog
      size="md"
      icon={<CalendarPlus className="size-5" />}
      title={draft.id ? "تعديل مناسبة" : "إضافة مناسبة"}
      onClose={onClose}
      busy={saving}
      closeOnBackdrop={false}
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      footer={
        <div className="flex w-full justify-end gap-2">
          <button type="button" onClick={onClose} className={btn.secondary} disabled={saving}>
            إلغاء
          </button>
          <button type="submit" className={btn.primary} disabled={saving}>
            {saving ? "جارٍ الحفظ…" : "حفظ"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field id="ev-title" label="اسم المناسبة" required>
          <input id="ev-title" className={field} value={draft.title} onChange={(e) => set("title", e.target.value)} autoFocus />
        </Field>
        {showCategory && (
          <Field id="ev-cat" label="التصنيف" required>
            <div className="flex flex-wrap gap-1.5">
              {CALENDAR_CATEGORIES.filter((c) => c.key !== "CHARITY").map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => set("category", c.key)}
                  aria-pressed={draft.category === c.key}
                  className={cx(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-caption font-medium transition",
                    draft.category === c.key
                      ? c.chip
                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  )}
                >
                  <span className={cx("size-2 rounded-full", c.dot)} />
                  {c.label}
                </button>
              ))}
            </div>
          </Field>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="ev-start" label="التاريخ" required>
            <DateField id="ev-start" value={draft.startsOn} onChange={(v) => set("startsOn", v)} min={CALENDAR_FROM} max={CALENDAR_TO} />
          </Field>
          <Field id="ev-end" label="إلى (للفترات)">
            <DateField
              id="ev-end"
              value={draft.endsOn}
              onChange={(v) => set("endsOn", v)}
              min={draft.startsOn || CALENDAR_FROM}
              max={CALENDAR_TO}
              placeholder="يوم واحد"
            />
          </Field>
        </div>
        {showCategory && (
          <Switch checked={draft.approximate} onChange={(v) => set("approximate", v)} label="تاريخ تقريبي" />
        )}
        <Field id="ev-desc" label="الوصف">
          <textarea
            id="ev-desc"
            rows={3}
            className={cx(field, "h-auto py-2 leading-6")}
            value={draft.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </Field>
      </div>
    </Dialog>
  );
}
