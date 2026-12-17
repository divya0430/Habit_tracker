import { useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import Button from "../components/Button";
import { Card, CardTitle, PageHeader } from "../components/Card";
import { ErrorBanner } from "../components/Feedback";
import { SelectField, TextField } from "../components/Form";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import { errorMessage, fieldErrors, tokenStore } from "../services/api";
import { authApi } from "../services/endpoints";

const timezones = () => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["UTC", "Asia/Kolkata", "Europe/London", "America/New_York", "America/Los_Angeles"];
  }
};

function ProfileForm() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ first_name: user.first_name, email: user.email, timezone: user.timezone });
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);
  const zones = timezones();
  if (!zones.includes(form.timezone)) zones.unshift(form.timezone);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setBanner("");
    try {
      await updateProfile(form);
      toast.success("Profile saved.");
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      setBanner(Object.keys(fields).length ? "" : errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardTitle hint={`Signed in as @${user.username}`}>Profile</CardTitle>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <ErrorBanner>{banner}</ErrorBanner>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="First name" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} error={errors.first_name} />
          <TextField label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} required />
        </div>
        <SelectField label="Timezone" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} error={errors.timezone} hint="Decides when your day starts and ends, so streaks and reminders follow your clock.">
          {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
        </SelectField>
        <div className="flex justify-end"><Button type="submit" loading={saving}>Save profile</Button></div>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const toast = useToast();
  const [form, setForm] = useState({ old_password: "", new_password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBanner("");
    if (form.new_password !== form.confirm) return setErrors({ confirm: "Passwords don't match." });
    setErrors({});
    setSaving(true);
    try {
      const { token } = await authApi.changePassword({ old_password: form.old_password, new_password: form.new_password });
      tokenStore.set(token); // the server rotates the token when the password changes
      setForm({ old_password: "", new_password: "", confirm: "" });
      toast.success("Password changed.");
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      setBanner(Object.keys(fields).length ? "" : errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardTitle>Change password</CardTitle>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <ErrorBanner>{banner}</ErrorBanner>
        <TextField label="Current password" type="password" autoComplete="current-password" value={form.old_password} onChange={(e) => setForm({ ...form, old_password: e.target.value })} error={errors.old_password} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="New password" type="password" autoComplete="new-password" value={form.new_password} onChange={(e) => setForm({ ...form, new_password: e.target.value })} error={errors.new_password} required />
          <TextField label="Confirm new password" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} error={errors.confirm} required />
        </div>
        <div className="flex justify-end"><Button type="submit" loading={saving}>Change password</Button></div>
      </form>
    </Card>
  );
}

export default function Profile() {
  const { theme, setTheme } = useTheme();
  const { logout } = useAuth();
  const options = [["light", "Light", Sun], ["dark", "Dark", Moon], ["system", "System", Monitor]];
  return (
    <div className="space-y-5">
      <PageHeader title="Profile & settings" />
      <ProfileForm />
      <Card>
        <CardTitle hint="Saved to your account, so it follows you across devices.">Appearance</CardTitle>
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Theme">
          {options.map(([value, label, Icon]) => (
            <button key={value} role="radio" aria-checked={theme === value} onClick={() => setTheme(value)}
              className={`flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-sm font-semibold transition-colors ${theme === value ? "border-primary bg-lavender text-deep ring-2 ring-primary/30" : "border-line text-muted-strong hover:bg-lavender"}`}>
              <Icon size={22} aria-hidden /> {label}
            </button>
          ))}
        </div>
      </Card>
      <PasswordForm />
      <Card>
        <CardTitle>Session</CardTitle>
        <Button variant="secondary" onClick={logout}>Log out</Button>
      </Card>
    </div>
  );
}
