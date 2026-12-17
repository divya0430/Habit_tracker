import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Button from "../components/Button";
import { ErrorBanner } from "../components/Feedback";
import { TextField } from "../components/Form";
import { useAuth } from "../context/AuthContext";
import { errorMessage } from "../services/api";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(form);
      navigate(location.state?.from || "/", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-1.5 text-muted-strong">Log in to pick up your streak.</p>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <ErrorBanner>{error}</ErrorBanner>
        <TextField label="Username or email" autoComplete="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required autoFocus />
        <TextField label="Password" type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <Button type="submit" loading={busy} className="w-full">Log in</Button>
      </form>
      <p className="mt-6 text-sm text-muted-strong">
        New to HabitFlow? <Link to="/register" className="font-semibold text-deep underline-offset-4 hover:underline">Create an account</Link>
      </p>
    </div>
  );
}
