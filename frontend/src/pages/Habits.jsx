import { useMemo, useState } from "react";
import { Bell, Flame, Moon, Pencil, Plus, SkipForward, Trash2, ListChecks, Check } from "lucide-react";
import Button from "../components/Button";
import CategoryBadge from "../components/CategoryBadge";
import { Card, PageHeader } from "../components/Card";
import { Badge, EmptyState, ErrorState, PageLoader } from "../components/Feedback";
import HabitForm from "../components/HabitForm";
import { ConfirmDialog, Modal } from "../components/Modal";
import ProgressBar from "../components/ProgressBar";
import { useToast } from "../context/ToastContext";
import { useAsync } from "../hooks/useAsync";
import { errorMessage } from "../services/api";
import { habitsApi, skipsApi } from "../services/endpoints";
import { useAuth } from "../context/AuthContext";
import { CATEGORIES, formatTime, plural, scheduleLabel, todayInTimezone } from "../utils/format";

const STATUS = [
  ["all", "All"],
  ["pending", "Pending today"],
  ["done", "Done today"],
  ["off", "Not today"],
];

function matchesStatus(h, status) {
  if (status === "pending") return h.scheduled_today && !h.completed_today && !h.skipped_today;
  if (status === "done") return h.completed_today;
  if (status === "off") return !h.scheduled_today;
  return true;
}

function Chip({ active, onClick, children }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${active ? "border-transparent bg-btn text-white" : "border-line bg-card text-muted-strong hover:bg-lavender"}`}>
      {children}
    </button>
  );
}

export default function Habits() {
  const { data: habits, loading, error, reload, refresh } = useAsync(habitsApi.list);
  const toast = useToast();
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState(undefined); // undefined = closed, null = new, object = edit
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(null);

  const visible = useMemo(
    () => (habits || []).filter((h) => (category === "all" || h.category === category) && matchesStatus(h, status)),
    [habits, category, status],
  );

  const save = async (body) => {
    if (editing) await habitsApi.update(editing.id, body);
    else await habitsApi.create(body);
    toast.success(editing ? "Habit updated." : "Habit created.");
    setEditing(undefined);
    await refresh();
  };

  const act = async (id, action, message) => {
    setBusy(id);
    try {
      await action();
      await refresh();
      if (message) toast.success(message);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const confirmDelete = async () => {
    setBusy(deleting.id);
    try {
      await habitsApi.remove(deleting.id);
      toast.success(`“${deleting.name}” deleted. Its history stays in your calendar.`);
      setDeleting(null);
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const { user } = useAuth();
  const today = todayInTimezone(user.timezone);

  return (
    <div>
      <PageHeader title="My habits" subtitle="Everything you're building, in one place." actions={<Button onClick={() => setEditing(null)}><Plus size={16} /> New habit</Button>} />

      {loading && !habits ? <PageLoader /> : error && !habits ? <ErrorState message={error} onRetry={reload} /> : habits.length === 0 ? (
        <EmptyState icon={ListChecks} title="No habits yet" action={<Button onClick={() => setEditing(null)}><Plus size={16} /> Create your first habit</Button>}>
          Choose a name, a category and how often you want to do it. You can add reminders and weekly targets too.
        </EmptyState>
      ) : (
        <>
          <div className="mb-5 space-y-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
              {STATUS.map(([value, label]) => <Chip key={value} active={status === value} onClick={() => setStatus(value)}>{label}</Chip>)}
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
              <Chip active={category === "all"} onClick={() => setCategory("all")}>All categories</Chip>
              {CATEGORIES.map((c) => <Chip key={c.value} active={category === c.value} onClick={() => setCategory(c.value)}>{c.label}</Chip>)}
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState title="No habits match these filters">Try a different category or status.</EmptyState>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {visible.map((h) => (
                <Card key={h.id} as="article" className="flex flex-col gap-4">
                  <div className="flex items-start gap-3">
                    <CategoryBadge category={h.category} iconOnly />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-lg font-semibold leading-tight">{h.name}</h3>
                      <p className="text-sm text-muted-strong">{scheduleLabel(h)}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" aria-label={`Edit ${h.name}`} onClick={() => setEditing(h)}><Pencil size={17} /></Button>
                      <Button size="icon" variant="ghost" aria-label={`Delete ${h.name}`} onClick={() => setDeleting(h)}><Trash2 size={17} /></Button>
                    </div>
                  </div>
                  {h.description && <p className="text-sm text-muted-strong">{h.description}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryBadge category={h.category} />
                    <Badge tone="muted"><Flame size={12} /> {plural(h.current_streak, "day")}</Badge>
                    {h.reminder_time && <Badge tone="muted"><Bell size={12} /> {formatTime(h.reminder_time)}</Badge>}
                    {h.completed_today && <Badge tone="success"><Check size={12} /> Done today</Badge>}
                    {h.skipped_today && <Badge tone="warn"><Moon size={12} /> Skipped today</Badge>}
                    {h.start_date > today && <Badge tone="muted">Starts {h.start_date}</Badge>}
                  </div>
                  <div>
                    <div className="mb-1.5 flex justify-between text-xs text-muted-strong">
                      <span>This week</span>
                      <span className="tabular-nums">{h.week_completed} / {h.weekly_target} days</span>
                    </div>
                    <ProgressBar value={(h.week_completed / h.weekly_target) * 100} label={`${h.name} weekly progress`} tone={h.week_completed >= h.weekly_target ? "success" : "primary"} />
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
                    <span className="text-xs text-muted-strong">Longest {plural(h.longest_streak, "day")} · {h.completed_total} total</span>
                    {h.scheduled_today && (
                      <div className="flex gap-2">
                        {!h.completed_today && !h.skipped_today && (
                          <Button size="sm" variant="ghost" disabled={busy === h.id} onClick={() => act(h.id, () => skipsApi.create({ habit: h.id, date: today }), "Skipped for today.")}><SkipForward size={14} /> Skip</Button>
                        )}
                        <Button size="sm" variant={h.completed_today ? "secondary" : "primary"} loading={busy === h.id}
                          onClick={() => act(h.id, () => (h.completed_today ? habitsApi.undo(h.id) : habitsApi.complete(h.id)))}>
                          {h.completed_today ? "Undo" : "Mark done"}
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {editing !== undefined && (
        <Modal title={editing ? "Edit habit" : "New habit"} wide onClose={() => setEditing(undefined)}>
          <HabitForm habit={editing} onSave={save} onCancel={() => setEditing(undefined)} />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog title="Delete this habit?" loading={busy === deleting.id} onCancel={() => setDeleting(null)} onConfirm={confirmDelete}
          message={`“${deleting.name}” will disappear from your habits, reminders and goals. Past completions are kept, so your calendar and streaks stay accurate.`} />
      )}
    </div>
  );
}
