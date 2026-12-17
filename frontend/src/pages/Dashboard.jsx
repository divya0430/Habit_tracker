import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, CalendarOff, Check, CheckCircle2, Flame, ListChecks, Moon, Plus, SkipForward, Trophy, Undo2 } from "lucide-react";
import Button from "../components/Button";
import CategoryBadge from "../components/CategoryBadge";
import { Card, CardTitle, PageHeader, StatCard } from "../components/Card";
import { EmptyState, ErrorState, PageLoader, Badge } from "../components/Feedback";
import ProgressBar from "../components/ProgressBar";
import { useToast } from "../context/ToastContext";
import { useAsync } from "../hooks/useAsync";
import { errorMessage } from "../services/api";
import { habitsApi, skipsApi, statsApi } from "../services/endpoints";
import { categoryMeta, formatDate, formatTime, greeting, plural } from "../utils/format";

function ChecklistItem({ habit, busy, onToggle, onSkip, onUnskip }) {
  const { completed, skipped } = habit;
  return (
    <li className={`flex items-center gap-3 rounded-xl border border-line px-3.5 py-3 transition-colors ${completed ? "bg-lavender/70" : "bg-card"}`}>
      <button
        onClick={() => onToggle(habit)}
        disabled={busy}
        role="checkbox"
        aria-checked={completed}
        aria-label={`${completed ? "Mark not done" : "Mark done"}: ${habit.name}`}
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 transition-colors disabled:opacity-60 ${completed ? "border-transparent bg-btn text-white" : "border-primary/50 hover:bg-lavender"}`}
      >
        {completed && <Check size={16} strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`truncate font-semibold ${completed || skipped ? "text-muted-strong" : ""} ${completed ? "line-through decoration-primary/60" : ""}`}>{habit.name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-strong">
          <span>{categoryMeta(habit.category).label}</span>
          {habit.reminder_time && <span>Reminder {formatTime(habit.reminder_time)}</span>}
          {habit.current_streak > 0 && <span className="flex items-center gap-1"><Flame size={12} className="text-primary" aria-hidden />{plural(habit.current_streak, "day")}</span>}
        </p>
      </div>
      {skipped ? (
        <Button size="sm" variant="ghost" onClick={() => onUnskip(habit)} disabled={busy}><Undo2 size={14} /> Undo skip</Button>
      ) : !completed ? (
        <Button size="sm" variant="ghost" onClick={() => onSkip(habit)} disabled={busy} aria-label={`Skip ${habit.name} today`}><SkipForward size={14} /> Skip</Button>
      ) : null}
    </li>
  );
}

export default function Dashboard() {
  const { data, loading, error, reload, refresh } = useAsync(statsApi.dashboard);
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);

  const run = async (id, action, success) => {
    setBusyId(id);
    try {
      await action();
      await refresh();
      if (success) toast.success(success);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) return <PageLoader label="Loading your day…" />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;

  const { today, streaks, week, recent_activity: recent, user, date } = data;
  const todayHabits = today.habits;
  const toggle = (h) => run(`h${h.id}`, () => (h.completed ? habitsApi.undo(h.id) : habitsApi.complete(h.id)));
  const skip = (h) => run(`h${h.id}`, () => skipsApi.create({ habit: h.id, date }), `${h.name} skipped for today. Your streak is safe.`);
  const unskip = (h) => run(`h${h.id}`, () => skipsApi.cancel(h.id, date));
  const toggleRest = () => run("rest", () => (data.rest_day ? skipsApi.cancel(null, date) : skipsApi.create({ date })), data.rest_day ? "Rest day cancelled." : "Today is a rest day. Your streak is safe.");

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${user.name}`}
        subtitle={formatDate(date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
        actions={data.habit_count > 0 && (
          <Button variant="secondary" onClick={toggleRest} loading={busyId === "rest"}>
            {data.rest_day ? <><CalendarCheck size={16} /> Cancel rest day</> : <><Moon size={16} /> Take today as a rest day</>}
          </Button>
        )}
      />

      {data.habit_count === 0 ? (
        <EmptyState icon={ListChecks} title="Start with one habit" action={<Link to="/habits"><Button><Plus size={16} /> Create a habit</Button></Link>}>
          Pick something small you can do most days. Your dashboard, streaks and charts fill in as you check it off.
        </EmptyState>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardTitle hint={data.rest_day ? "Rest day: nothing is expected today and your streak is protected." : `${today.completed} of ${today.scheduled} done`}
              action={<span className="font-display text-3xl font-semibold tabular-nums text-deep">{today.percent}%</span>}>
              Today's habits
            </CardTitle>
            <ProgressBar value={today.percent} label="Today's completion" className="mb-5" />
            <div className="mb-5 grid grid-cols-3 gap-3 text-center text-sm">
              {[["Scheduled", today.scheduled], ["Completed", today.completed], ["Pending", today.pending]].map(([label, n]) => (
                <div key={label} className="rounded-xl bg-lavender px-2 py-2.5">
                  <p className="font-display text-2xl font-semibold tabular-nums">{n}</p>
                  <p className="text-xs text-muted-strong">{label}</p>
                </div>
              ))}
            </div>
            {todayHabits.length === 0 ? (
              <p className="rounded-xl bg-lavender px-4 py-6 text-center text-sm text-muted-strong">Nothing is scheduled today. Enjoy the day off.</p>
            ) : (
              <ul className="space-y-2">
                {todayHabits.map((h) => (
                  <ChecklistItem key={h.id} habit={h} busy={busyId === `h${h.id}`} onToggle={toggle} onSkip={skip} onUnskip={unskip} />
                ))}
              </ul>
            )}
            {today.pending === 0 && today.scheduled > 0 && (
              <p className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-success"><CheckCircle2 size={18} /> All done for today.</p>
            )}
          </Card>

          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-5 lg:grid-cols-1">
              <StatCard icon={Flame} label="Current streak" value={plural(streaks.current, "day")} sub="Days with any habit done" />
              <StatCard icon={Trophy} label="Longest streak" value={plural(streaks.longest, "day")} sub="Your best run so far" />
            </div>
            <Card>
              <CardTitle hint={`${week.completed} of ${week.scheduled} done so far`}>This week</CardTitle>
              <div className="flex h-28 items-end justify-between gap-2">
                {week.days.map((d) => (
                  <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5" title={`${formatDate(d.date, { weekday: "long", month: "short", day: "numeric" })}: ${d.completed}/${d.scheduled}`}>
                    <div className="flex h-20 w-full items-end overflow-hidden rounded-lg bg-soft">
                      <div className={`w-full rounded-lg ${d.rest_day ? "heat-skip h-full" : "bg-primary"}`} style={d.rest_day ? undefined : { height: `${d.percent ?? 0}%` }} />
                    </div>
                    <span className={`text-xs ${d.is_today ? "font-bold text-deep" : "text-muted-strong"}`}>{d.weekday}</span>
                  </div>
                ))}
              </div>
              <ProgressBar value={week.percent} label="Weekly progress" className="mt-4" />
            </Card>
          </div>

          <Card className="lg:col-span-3">
            <CardTitle>Recent activity</CardTitle>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-strong">Completed habits show up here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {recent.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span className="flex items-center gap-3"><CategoryBadge category={r.category} iconOnly /><span className="font-semibold">{r.habit}</span></span>
                    <span className="flex items-center gap-2 text-muted-strong">
                      {formatDate(r.date, { weekday: "short", month: "short", day: "numeric" })}
                      {r.date === date && <Badge tone="success">Today</Badge>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
