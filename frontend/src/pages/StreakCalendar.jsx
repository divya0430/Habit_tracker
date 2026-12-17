import { useState } from "react";
import { CalendarCheck, CalendarDays, ChevronLeft, ChevronRight, Flame, Moon, Plus, Trash2, Trophy, Zap } from "lucide-react";
import Button from "../components/Button";
import { Card, CardTitle, PageHeader, StatCard } from "../components/Card";
import { Badge, EmptyState, ErrorState, PageLoader, Spinner } from "../components/Feedback";
import { SelectField, TextField } from "../components/Form";
import Heatmap from "../components/Heatmap";
import { useToast } from "../context/ToastContext";
import { useAsync } from "../hooks/useAsync";
import { errorMessage } from "../services/api";
import { habitsApi, skipsApi, statsApi } from "../services/endpoints";
import { formatDate, plural } from "../utils/format";

function RestDays({ habits, today }) {
  const toast = useToast();
  const { data: skips, loading, error, reload, refresh } = useAsync(() => skipsApi.list());
  const [form, setForm] = useState({ date: "", habit: "", reason: "" });
  const [saving, setSaving] = useState(false);

  const add = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await skipsApi.create({ date: form.date, habit: form.habit || null, reason: form.reason });
      toast.success("Rest day planned. It won't break your streak.");
      setForm({ date: "", habit: "", reason: "" });
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };
  const remove = async (id) => {
    try {
      await skipsApi.remove(id);
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const list = (items, empty) =>
    items.length === 0 ? <p className="text-sm text-muted-strong">{empty}</p> : (
      <ul className="divide-y divide-line">
        {items.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="font-semibold">{formatDate(s.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}{s.date === today && <Badge className="ml-2">Today</Badge>}</p>
              <p className="truncate text-xs text-muted-strong">{s.habit_name ? `Skip: ${s.habit_name}` : "Rest day for all habits"}{s.reason ? ` · ${s.reason}` : ""}</p>
            </div>
            <Button size="icon" variant="ghost" aria-label="Remove skip day" onClick={() => remove(s.id)}><Trash2 size={16} /></Button>
          </li>
        ))}
      </ul>
    );

  const upcoming = (skips || []).filter((s) => s.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = (skips || []).filter((s) => s.date < today);

  return (
    <Card>
      <CardTitle hint="Planned rest days and skipped habits keep your streak alive. They never count as completions.">Rest days & skips</CardTitle>
      <form onSubmit={add} className="mb-6 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <TextField label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
        <SelectField label="Applies to" value={form.habit} onChange={(e) => setForm({ ...form, habit: e.target.value })}>
          <option value="">All habits (rest day)</option>
          {habits.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
        </SelectField>
        <TextField label="Reason (optional)" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} maxLength={200} />
        <Button type="submit" loading={saving}><Plus size={16} /> Plan</Button>
      </form>
      {loading && !skips ? <Spinner /> : error && !skips ? <ErrorState message={error} onRetry={reload} /> : (
        <div className="grid gap-6 md:grid-cols-2">
          <div><h3 className="mb-2 font-semibold">Today & upcoming</h3>{list(upcoming, "No planned rest days.")}</div>
          <div><h3 className="mb-2 font-semibold">Past</h3>{list(past, "Nothing skipped yet.")}</div>
        </div>
      )}
    </Card>
  );
}

export default function StreakCalendar() {
  const [year, setYear] = useState(null); // null = current year (decided by the server)
  const [habitId, setHabitId] = useState("");
  const habits = useAsync(habitsApi.list);
  const streaks = useAsync(statsApi.streaks);
  const calendar = useAsync(() => statsApi.calendar({ ...(year ? { year } : {}), ...(habitId ? { habit: habitId } : {}) }), [year, habitId]);

  if (calendar.loading && !calendar.data) return <PageLoader label="Building your calendar…" />;
  if (calendar.error && !calendar.data) return <ErrorState message={calendar.error} onRetry={calendar.reload} />;

  const cal = calendar.data;
  const { summary } = cal;
  const currentYear = Number(cal.today.slice(0, 4));
  const minYear = Math.min(...cal.years);
  const habitList = habits.data || [];
  const selected = habitList.find((h) => String(h.id) === habitId);

  return (
    <div>
      <PageHeader title="Streak calendar" subtitle="Every square is a day. Darker means more of your plan done." actions={
        <>
          <select aria-label="Show habit" className="field !w-auto" value={habitId} onChange={(e) => setHabitId(e.target.value)}>
            <option value="">All habits</option>
            {habitList.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
          <div className="flex items-center rounded-xl border border-line bg-card">
            <Button size="icon" variant="ghost" aria-label="Previous year" disabled={cal.year <= minYear} onClick={() => setYear(cal.year - 1)}><ChevronLeft size={18} /></Button>
            <span className="w-16 text-center font-display text-lg font-semibold tabular-nums">{cal.year}</span>
            <Button size="icon" variant="ghost" aria-label="Next year" disabled={cal.year >= currentYear} onClick={() => setYear(cal.year + 1)}><ChevronRight size={18} /></Button>
          </div>
        </>
      } />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={CalendarDays} label="Active days" value={summary.active_days} sub={`in ${cal.year}`} />
        <StatCard icon={Flame} label="Current streak" value={plural(summary.current_streak, "day")} />
        <StatCard icon={Trophy} label="Longest streak" value={plural(summary.longest_streak, "day")} sub="all time" />
        <StatCard icon={Zap} label="Habits completed" value={summary.total_completions} sub={`in ${cal.year}`} />
      </div>

      <Card className="mb-5">
        <CardTitle hint={selected ? `Showing only “${selected.name}”` : "Showing all habits together"}>
          {selected ? selected.name : "Activity"} in {cal.year}
        </CardTitle>
        {calendar.loading && <div className="mb-2"><Spinner size={16} /></div>}
        <Heatmap year={cal.year} days={cal.days} today={cal.today} habitMode={Boolean(habitId)} />
        {summary.total_completions === 0 && !calendar.loading && (
          <p className="mt-3 text-sm text-muted-strong">No completions recorded for {cal.year} yet.</p>
        )}
      </Card>

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle>How streaks are counted</CardTitle>
          {streaks.data ? (
            <dl className="space-y-3 text-sm">
              <div><dt className="flex items-center gap-2 font-semibold"><CalendarCheck size={16} className="text-primary" /> Overall streak</dt><dd className="mt-0.5 text-muted-strong">{streaks.data.definitions.overall}</dd></div>
              <div><dt className="flex items-center gap-2 font-semibold"><Flame size={16} className="text-primary" /> Habit streak</dt><dd className="mt-0.5 text-muted-strong">{streaks.data.definitions.habit}</dd></div>
              <div><dt className="flex items-center gap-2 font-semibold"><Moon size={16} className="text-primary" /> Rest days</dt><dd className="mt-0.5 text-muted-strong">A planned rest day or skip keeps a streak going without adding to it. A scheduled day with nothing done and no skip breaks it.</dd></div>
            </dl>
          ) : <Spinner />}
        </Card>
        <Card>
          <CardTitle>Habit streaks</CardTitle>
          {!streaks.data ? <Spinner /> : streaks.data.habits.length === 0 ? (
            <EmptyState title="No habits yet">Create a habit to start a streak.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-muted-strong"><tr><th className="pb-2 font-medium">Habit</th><th className="pb-2 text-right font-medium">Current</th><th className="pb-2 text-right font-medium">Longest</th><th className="pb-2 text-right font-medium">Total</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {streaks.data.habits.map((h) => (
                    <tr key={h.id}><td className="py-2 font-semibold">{h.name}</td><td className="py-2 text-right tabular-nums">{h.current}</td><td className="py-2 text-right tabular-nums">{h.longest}</td><td className="py-2 text-right tabular-nums">{h.completions}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {habits.data && <RestDays habits={habitList} today={cal.today} />}
    </div>
  );
}
