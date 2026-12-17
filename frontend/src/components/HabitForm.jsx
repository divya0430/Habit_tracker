import { useState } from "react";
import Button from "./Button";
import { ErrorBanner } from "./Feedback";
import { Field, SelectField, TextAreaField, TextField } from "./Form";
import { errorMessage, fieldErrors } from "../services/api";
import { CATEGORIES, WEEKDAYS } from "../utils/format";

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

/** Create/edit form. ``habit`` is null when creating. ``onSave`` must return a promise. */
export default function HabitForm({ habit, onSave, onCancel }) {
  const [form, setForm] = useState(() => ({
    name: habit?.name ?? "",
    description: habit?.description ?? "",
    category: habit?.category ?? "study",
    frequency: habit?.frequency ?? "daily",
    weekdays: habit?.frequency === "weekdays" ? habit.weekdays : [0, 1, 2, 3, 4],
    weekly_target: habit?.weekly_target ?? 7,
    start_date: habit?.start_date ?? "",
    reminder_time: habit?.reminder_time?.slice(0, 5) ?? "",
  }));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState("");

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const scheduledDays = form.frequency === "daily" ? 7 : form.weekdays.length;
  const targetMax = Math.max(scheduledDays, 1);
  const target = Math.min(form.weekly_target, targetMax);

  const toggleDay = (day) =>
    set("weekdays", form.weekdays.includes(day) ? form.weekdays.filter((d) => d !== day) : [...form.weekdays, day].sort());

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    setBanner("");
    setSaving(true);
    const body = {
      name: form.name,
      description: form.description,
      category: form.category,
      frequency: form.frequency,
      weekdays: form.frequency === "daily" ? ALL_DAYS : form.weekdays,
      weekly_target: target,
      reminder_time: form.reminder_time || null,
    };
    if (form.start_date) body.start_date = form.start_date;
    try {
      await onSave(body);
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      setBanner(Object.keys(fields).length ? "" : errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <ErrorBanner>{banner}</ErrorBanner>
      <TextField label="Habit name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Read 20 pages" maxLength={100} required error={errors.name} />
      <TextAreaField label="Description (optional)" value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={500} error={errors.description} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Category" value={form.category} onChange={(e) => set("category", e.target.value)} error={errors.category}>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </SelectField>
        <SelectField label="Repeat" value={form.frequency} onChange={(e) => set("frequency", e.target.value)}>
          <option value="daily">Every day</option>
          <option value="weekdays">Selected weekdays</option>
        </SelectField>
      </div>

      {form.frequency === "weekdays" && (
        <Field label="Which days?" error={errors.weekdays}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Weekdays">
            {WEEKDAYS.map((d) => {
              const on = form.weekdays.includes(d.value);
              return (
                <button key={d.value} type="button" aria-pressed={on} title={d.label} onClick={() => toggleDay(d.value)}
                  className={`h-10 w-12 rounded-xl border text-sm font-semibold transition-colors ${on ? "border-transparent bg-btn text-white" : "border-line bg-card text-muted-strong hover:bg-lavender"}`}>
                  {d.short}
                </button>
              );
            })}
          </div>
        </Field>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label="Weekly target" value={target} onChange={(e) => set("weekly_target", Number(e.target.value))} error={errors.weekly_target}>
          {Array.from({ length: targetMax }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>{n} {n === 1 ? "day" : "days"} / week</option>
          ))}
        </SelectField>
        <TextField label="Start date" type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} hint={habit ? undefined : "Defaults to today"} error={errors.start_date} />
        <TextField label="Reminder (optional)" type="time" value={form.reminder_time} onChange={(e) => set("reminder_time", e.target.value)} error={errors.reminder_time} />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={saving}>{habit ? "Save changes" : "Create habit"}</Button>
      </div>
    </form>
  );
}
