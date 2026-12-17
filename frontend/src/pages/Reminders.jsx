import { useState } from "react";
import { Bell, BellOff, BellRing, Info, Plus, Trash2 } from "lucide-react";
import Button from "../components/Button";
import CategoryBadge from "../components/CategoryBadge";
import { Card, CardTitle, PageHeader } from "../components/Card";
import { Badge, EmptyState, ErrorState, PageLoader } from "../components/Feedback";
import { SelectField, TextField, Toggle } from "../components/Form";
import { ConfirmDialog } from "../components/Modal";
import { useToast } from "../context/ToastContext";
import { NOTIFY_KEY, notificationsSupported, remindersEnabledLocally } from "../hooks/useReminderNotifier";
import { useAsync } from "../hooks/useAsync";
import { errorMessage } from "../services/api";
import { habitsApi, remindersApi } from "../services/endpoints";
import { formatTime } from "../utils/format";

function PermissionCard() {
  const toast = useToast();
  const supported = notificationsSupported();
  const [permission, setPermission] = useState(supported ? Notification.permission : "unsupported");
  const [enabled, setEnabled] = useState(remindersEnabledLocally);

  const ask = async () => {
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") toast.success("Browser notifications are on.");
    else if (result === "denied") toast.error("Notifications are blocked. Allow them in your browser's site settings.");
  };
  const toggle = (on) => {
    localStorage.setItem(NOTIFY_KEY, on ? "on" : "off");
    setEnabled(on);
  };
  const test = () => new Notification("HabitFlow", { body: "Notifications are working. This is a test." });

  const status = { granted: ["success", "Allowed"], denied: ["warn", "Blocked"], default: ["muted", "Not asked yet"], unsupported: ["muted", "Not supported"] }[permission];

  return (
    <Card>
      <CardTitle action={<Badge tone={status[0]}>{status[1]}</Badge>} hint="Used to alert you when a habit is still pending after its reminder time.">Browser notifications</CardTitle>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Toggle checked={enabled} onChange={toggle} label="Reminders on this device" />
          <span className="text-sm font-semibold">Reminders on this device</span>
        </div>
        <div className="flex gap-2">
          {permission === "default" && <Button onClick={ask}><BellRing size={16} /> Allow notifications</Button>}
          {permission === "granted" && <Button variant="secondary" onClick={test}>Send a test</Button>}
        </div>
      </div>
      {permission === "denied" && <p className="mt-3 text-sm text-muted-strong">Your browser is blocking notifications for this site. Change it in the address bar's site settings, then reload. In-app reminders still appear while HabitFlow is open.</p>}
      {permission === "unsupported" && <p className="mt-3 text-sm text-muted-strong">This browser doesn't support notifications. In-app reminders still appear while HabitFlow is open.</p>}
      <div className="mt-4 flex gap-2.5 rounded-xl bg-lavender px-3.5 py-3 text-sm text-muted-strong">
        <Info size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden />
        <p><strong className="text-ink">Reminders only work while HabitFlow is open</strong> in a browser tab on this device. If the browser or tab is closed, nothing is delivered, because there is no server-side push service. A reminder fires once per day, and only if the habit is still pending.</p>
      </div>
    </Card>
  );
}

export default function Reminders() {
  const reminders = useAsync(remindersApi.list);
  const habits = useAsync(habitsApi.list);
  const toast = useToast();
  const [form, setForm] = useState({ habit: "", time: "08:00" });
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(null);

  if ((reminders.loading && !reminders.data) || (habits.loading && !habits.data)) return <PageLoader />;
  if (reminders.error && !reminders.data) return <ErrorState message={reminders.error} onRetry={reminders.reload} />;
  if (habits.error && !habits.data) return <ErrorState message={habits.error} onRetry={habits.reload} />;

  const list = reminders.data;
  const without = habits.data.filter((h) => !list.some((r) => r.habit === h.id));

  const run = async (action, message) => {
    try {
      await action();
      await reminders.refresh();
      habits.refresh();
      if (message) toast.success(message);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const add = async (e) => {
    e.preventDefault();
    setAdding(true);
    await run(() => remindersApi.create({ habit: Number(form.habit), time: form.time }), "Reminder added.");
    setForm({ habit: "", time: form.time });
    setAdding(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Reminders" subtitle="A nudge at the time you choose, for habits you haven't done yet." />
      <PermissionCard />

      <Card>
        <CardTitle>Habit reminders</CardTitle>
        {habits.data.length === 0 ? (
          <EmptyState icon={Bell} title="No habits to remind you about">Create a habit first, then set a reminder time for it.</EmptyState>
        ) : (
          <>
            {without.length > 0 && (
              <form onSubmit={add} className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                <SelectField label="Habit" value={form.habit} onChange={(e) => setForm({ ...form, habit: e.target.value })} required>
                  <option value="" disabled>Choose a habit…</option>
                  {without.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </SelectField>
                <TextField label="Time" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required />
                <Button type="submit" loading={adding} disabled={!form.habit}><Plus size={16} /> Add</Button>
              </form>
            )}
            {list.length === 0 ? (
              <p className="rounded-xl bg-lavender px-4 py-6 text-center text-sm text-muted-strong">No reminders set. Add one above.</p>
            ) : (
              <ul className="divide-y divide-line">
                {list.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                    <CategoryBadge category={r.habit_category} iconOnly />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{r.habit_name}</p>
                      <p className="text-sm text-muted-strong">{r.enabled ? `Daily at ${formatTime(r.time)}` : "Paused"}</p>
                    </div>
                    <input aria-label={`Reminder time for ${r.habit_name}`} type="time" className="field !w-auto" defaultValue={r.time.slice(0, 5)}
                      onBlur={(e) => e.target.value && e.target.value !== r.time.slice(0, 5) && run(() => remindersApi.update(r.id, { time: e.target.value }), "Time updated.")} />
                    <Toggle checked={r.enabled} label={`Enable reminder for ${r.habit_name}`} onChange={(on) => run(() => remindersApi.update(r.id, { enabled: on }))} />
                    <Button size="icon" variant="ghost" aria-label={`Delete reminder for ${r.habit_name}`} onClick={() => setDeleting(r)}><Trash2 size={16} /></Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Card>

      {deleting && (
        <ConfirmDialog title="Delete this reminder?" message={`You'll no longer be reminded about “${deleting.habit_name}”. The habit itself is not affected.`} onCancel={() => setDeleting(null)}
          onConfirm={async () => { await run(() => remindersApi.remove(deleting.id), "Reminder deleted."); setDeleting(null); }} />
      )}
    </div>
  );
}
