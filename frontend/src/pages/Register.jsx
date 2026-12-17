import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Button from "../components/Button";
import { ErrorBanner } from "../components/Feedback";
import { TextField } from "../components/Form";
import { useAuth } from "../context/AuthContext";
import { errorMessage, fieldErrors } from "../services/api";

const browserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ first_name: "", username: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBanner("");
    if (form.password !== form.confirm) {
      setErrors({ confirm: "Passwords don't match." });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const { confirm, ...body } = form;
      await register({ ...body, timezone: browserTimezone() });
      navigate("/", { replace: true });
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      setBanner(Object.keys(fields).length ? "" : errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1.5 text-muted-strong">Free, and your data stays yours.</p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        <ErrorBanner>{banner}</ErrorBanner>
        <TextField label="First name" autoComplete="given-name" value={form.first_name} onChange={set("first_name")} error={errors.first_name} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Username" autoComplete="username" value={form.username} onChange={set("username")} error={errors.username} required />
          <TextField label="Email" type="email" autoComplete="email" value={form.email} onChange={set("email")} error={errors.email} required />
        </div>
        <TextField label="Password" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} error={errors.password} hint="At least 8 characters, not too common." required />
        <TextField label="Confirm password" type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} error={errors.confirm} required />
        <p className="text-xs text-muted-strong">Your timezone ({browserTimezone()}) decides when each day starts. You can change it later in settings.</p>
        <Button type="submit" loading={busy} className="w-full">Create account</Button>
      </form>
      <p className="mt-6 text-sm text-muted-strong">
        Already have an account? <Link to="/login" className="font-semibold text-deep underline-offset-4 hover:underline">Log in</Link>
      </p>
    </div>
  );
}
