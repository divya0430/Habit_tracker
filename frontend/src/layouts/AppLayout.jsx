import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { BarChart3, Bell, CalendarDays, Check, LayoutDashboard, ListChecks, LogOut, Menu, Moon, Settings, Sun, Target, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useReminderNotifier } from "../hooks/useReminderNotifier";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/habits", label: "My Habits", icon: ListChecks },
  { to: "/calendar", label: "Streak Calendar", icon: CalendarDays },
  { to: "/goals", label: "Weekly Goals", icon: Target },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/reminders", label: "Reminders", icon: Bell },
  { to: "/profile", label: "Profile & Settings", icon: Settings },
];

export function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-btn text-white">
        <Check size={20} strokeWidth={3} aria-hidden />
      </span>
      <span className="font-display text-xl font-semibold tracking-tight">HabitFlow</span>
    </div>
  );
}

function SidebarContent({ onNavigate }) {
  const { user, logout } = useAuth();
  const { dark, setTheme } = useTheme();
  const name = user.first_name || user.username;
  return (
    <div className="flex h-full flex-col">
      <div className="px-6 pb-6 pt-7"><Brand /></div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate}
            className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${isActive ? "bg-btn text-white shadow-sm" : "text-muted-strong hover:bg-lavender hover:text-ink"}`}>
            <Icon size={19} aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="m-3 rounded-2xl border border-line bg-lavender/60 p-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-soft font-display text-lg font-semibold text-deep">{name[0].toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="truncate text-xs text-muted-strong">@{user.username}</p>
          </div>
          <button onClick={() => setTheme(dark ? "light" : "dark")} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} className="rounded-lg p-2 text-muted-strong hover:bg-soft hover:text-ink">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
        <button onClick={logout} className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-muted-strong hover:bg-soft hover:text-ink">
          <LogOut size={16} aria-hidden /> Log out
        </button>
      </div>
    </div>
  );
}

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useReminderNotifier(true);

  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="min-h-full lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-card lg:block">
        <SidebarContent />
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-card/90 px-4 py-3 backdrop-blur lg:hidden">
        <Brand />
        <button aria-label="Open menu" onClick={() => setOpen(true)} className="rounded-lg p-2 text-ink hover:bg-lavender">
          <Menu size={22} />
        </button>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85%] bg-card shadow-pop" role="dialog" aria-label="Menu">
            <button aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-lg p-2 text-muted-strong hover:bg-lavender"><X size={20} /></button>
            <SidebarContent onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        <Outlet />
      </main>
    </div>
  );
}
