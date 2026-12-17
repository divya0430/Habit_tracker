import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, ChevronLeft, ChevronRight, Pencil, Plus, Target, Trash2 } from "lucide-react";
import Button from "../components/Button";
import { Card, CardTitle, PageHeader } from "../components/Card";
import { Badge, EmptyState, ErrorBanner, ErrorState, PageLoader } from "../components/Feedback";
import { SelectField, TextField } from "../components/Form";
import { ConfirmDialog, Modal } from "../components/Modal";
import ProgressBar from "../components/ProgressBar";
import { useToast } from "../context/ToastContext";
import { useAsync } from "../hooks/useAsync";
import { useThemeColors } from "../hooks/useThemeColors";
import { errorMessage, fieldErrors } from "../services/api";
import { goalsApi, habitsApi } from "../services/endpoints";
import { CATEGORIES, addDays, categoryMeta, formatDate, parseISO } from "../utils/format";

function GoalForm({ goal, habits, onSave, onCancel }) {
  const initialScope = goal?.habit ? `habit:${goal.habit}` : goal?.category ? `category:${goal.category}` : "any";
  const [form, setForm] = useState({ title: goal?.title ?? "", scope: initialScope, target_count: goal?.target_count ?? 4 });
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setBanner("");
    const [kind, value] = form.scope.split(":");
    try {
      await onSave({ title: form.title, target_count: Number(form.target_count), habit: kind === "habit" ? Number(value) : null, category: kind === "category" ? value : "" });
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
      <TextField label="Goal" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Reading: 4 days a week" maxLength={100} error={errors.title} required />
      <SelectField label="Counts completions from" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} error={errors.habit || errors.category}>
        <option value="any">Any habit</option>
        <optgroup label="A single habit">{habits.map((h) => <option key={h.id} value={`habit:${h.id}`}>{h.name}</option>)}</optgroup>
        <optgroup label="A whole category">{CATEGORIES.map((c) => <option key={c.value} value={`category:${c.value}`}>{c.label}</option>)}</optgroup>
      </SelectField>
      <SelectField label="Target" value={form.target_count} onChange={(e) => setForm({ ...form, target_count: e.target.value })} error={errors.target_count} hint="Days with at least one completion each week.">
        {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} {n === 1 ? "day" : "days"} per week</option>)}
      </SelectField>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={saving}>{goal ? "Save changes" : "Create goal"}</Button>
      </div>
    </form>
  );
}

export default function Goals() {
  const [week, setWeek] = useState(null); // any date inside the shown week; null = this week
  const goals = useAsync(() => goalsApi.list(week), [week]);
  const perf = useAsync(goalsApi.performance);
  const habits = useAsync(habitsApi.list);
  const colors = useThemeColors();
  const toast = useToast();
  const [editing, setEditing] = useState(undefined);
  const [deleting, setDeleting] = useState(null);
  const [removing, setRemoving] = useState(false);

  if (goals.loading && !goals.data) return <PageLoader />;
  if (goals.error && !goals.data) return <ErrorState message={goals.error} onRetry={goals.reload} />;

  const list = goals.data;
  const first = list[0]?.progress;
  const anyProgress = first || null;
  const reloadAll = () => Promise.all([goals.refresh(), perf.refresh()]);

  const save = async (body) => {
    if (editing) await goalsApi.update(editing.id, body);
    else await goalsApi.create(body);
    toast.success(editing ? "Goal updated." : "Goal created.");
    setEditing(undefined);
    await reloadAll();
  };
  const confirmDelete = async () => {
    setRemoving(true);
    try {
      await goalsApi.remove(deleting.id);
      toast.success("Goal deleted.");
      setDeleting(null);
      await reloadAll();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRemoving(false);
    }
  };

  const shownMonday = anyProgress?.week_start;
  const shift = (days) => setWeek(addDays(shownMonday || new Date().toISOString().slice(0, 10), days));
  const done = list.filter((g) => g.is_active && g.progress.achieved).length;
  const active = list.filter((g) => g.is_active);
  const weekLabel = shownMonday ? `${formatDate(shownMonday, { month: "short", day: "numeric" })} – ${formatDate(anyProgress.week_end, { month: "short", day: "numeric" })}` : "This week";

  return (
    <div>
      <PageHeader title="Weekly goals" subtitle="How many days a week you want to show up." actions={<Button onClick={() => setEditing(null)}><Plus size={16} /> New goal</Button>} />

      {list.length === 0 ? (
        <EmptyState icon={Target} title="Set your first weekly goal" action={<Button onClick={() => setEditing(null)}><Plus size={16} /> Create a goal</Button>}>
          For example “Exercise: 5 days a week”. Progress is counted from the habits you complete.
        </EmptyState>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center rounded-xl border border-line bg-card">
              <Button size="icon" variant="ghost" aria-label="Previous week" onClick={() => shift(-7)}><ChevronLeft size={18} /></Button>
              <span className="min-w-36 px-2 text-center text-sm font-semibold">{week ? weekLabel : `This week · ${weekLabel}`}</span>
              <Button size="icon" variant="ghost" aria-label="Next week" disabled={!week} onClick={() => { const next = addDays(week, 7); setWeek(parseISO(next) > new Date() ? null : next); }}><ChevronRight size={18} /></Button>
            </div>
            <p className="text-sm text-muted-strong"><span className="font-semibold text-ink">{done}</span> of {active.length} goals reached · {active.length - done} pending</p>
          </div>

          <div className="mb-6 grid gap-4 md:grid-cols-2">
            {list.map((g) => (
              <Card key={g.id} as="article" className={g.is_active ? "" : "opacity-60"}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-semibold">{g.title}</h3>
                    <p className="text-sm text-muted-strong">{g.habit_name ? g.habit_name : g.category ? `${categoryMeta(g.category).label} habits` : "Any habit"}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button size="icon" variant="ghost" aria-label={`Edit ${g.title}`} onClick={() => setEditing(g)}><Pencil size={16} /></Button>
                    <Button size="icon" variant="ghost" aria-label={`Delete ${g.title}`} onClick={() => setDeleting(g)}><Trash2 size={16} /></Button>
                  </div>
                </div>
                <div className="mt-4 flex items-end justify-between">
                  <p className="font-display text-3xl font-semibold tabular-nums">{g.progress.completed}<span className="text-lg text-muted-strong"> / {g.progress.target} days</span></p>
                  {!g.is_active ? <Badge tone="muted">Paused</Badge> : g.progress.achieved ? <Badge tone="success"><CheckCircle2 size={13} /> Reached</Badge> : <Badge tone="warn">{g.progress.remaining} to go</Badge>}
                </div>
                <ProgressBar value={g.progress.percent} label={`${g.title} progress`} tone={g.progress.achieved ? "success" : "primary"} className="mt-3" />
              </Card>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardTitle hint="Share of goal days completed, last 8 weeks">Weekly performance</CardTitle>
              {perf.data ? (
                <div className="h-56" role="img" aria-label="Weekly goal performance chart">
                  <ResponsiveContainer>
                    <BarChart data={perf.data.weekly.map((w) => ({ name: formatDate(w.week_start, { month: "short", day: "numeric" }), percent: w.percent ?? 0 }))}>
                      <CartesianGrid vertical={false} stroke={colors.line} />
                      <XAxis dataKey="name" tick={{ fill: colors.muted, fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} unit="%" tick={{ fill: colors.muted, fontSize: 12 }} axisLine={false} tickLine={false} width={42} />
                      <Tooltip formatter={(v) => [`${v}%`, "Performance"]} contentStyle={{ background: colors.card, border: `1px solid ${colors.line}`, borderRadius: 12, color: colors.ink }} cursor={{ fill: colors.soft }} />
                      <Bar dataKey="percent" fill={colors.primary} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <PageLoader />}
            </Card>
            <Card>
              <CardTitle hint="Average of weekly scores, last 6 months">Monthly performance</CardTitle>
              {perf.data ? (
                <div className="h-56" role="img" aria-label="Monthly goal performance chart">
                  <ResponsiveContainer>
                    <BarChart data={perf.data.monthly.map((m) => ({ name: formatDate(`${m.month}-01`, { month: "short" }), percent: m.percent ?? 0 }))}>
                      <CartesianGrid vertical={false} stroke={colors.line} />
                      <XAxis dataKey="name" tick={{ fill: colors.muted, fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} unit="%" tick={{ fill: colors.muted, fontSize: 12 }} axisLine={false} tickLine={false} width={42} />
                      <Tooltip formatter={(v) => [`${v}%`, "Performance"]} contentStyle={{ background: colors.card, border: `1px solid ${colors.line}`, borderRadius: 12, color: colors.ink }} cursor={{ fill: colors.soft }} />
                      <Bar dataKey="percent" fill={colors.deep} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <PageLoader />}
            </Card>
          </div>
        </>
      )}

      {editing !== undefined && (
        <Modal title={editing ? "Edit goal" : "New weekly goal"} onClose={() => setEditing(undefined)}>
          <GoalForm goal={editing} habits={habits.data || []} onSave={save} onCancel={() => setEditing(undefined)} />
        </Modal>
      )}
      {deleting && <ConfirmDialog title="Delete this goal?" loading={removing} message={`“${deleting.title}” and its progress history will be removed. Your habits and completions are not affected.`} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />}
    </div>
  );
}
