import { BookOpen, Dumbbell, GraduationCap, HeartPulse, Palette, Shapes, UserRound } from "lucide-react";

export const CATEGORIES = [
  { value: "study", label: "Study", icon: GraduationCap },
  { value: "fitness", label: "Fitness", icon: Dumbbell },
  { value: "health", label: "Health", icon: HeartPulse },
  { value: "reading", label: "Reading", icon: BookOpen },
  { value: "personal", label: "Personal", icon: UserRound },
  { value: "hobbies", label: "Hobbies", icon: Palette },
  { value: "other", label: "Other", icon: Shapes },
];
export const categoryMeta = (value) => CATEGORIES.find((c) => c.value === value) || CATEGORIES[CATEGORIES.length - 1];

export const WEEKDAYS = [
  { value: 0, short: "Mon", label: "Monday" },
  { value: 1, short: "Tue", label: "Tuesday" },
  { value: 2, short: "Wed", label: "Wednesday" },
  { value: 3, short: "Thu", label: "Thursday" },
  { value: 4, short: "Fri", label: "Friday" },
  { value: 5, short: "Sat", label: "Saturday" },
  { value: 6, short: "Sun", label: "Sunday" },
];

const pad = (n) => String(n).padStart(2, "0");

/** "2026-03-05" -> local Date at midnight (no timezone shifting). */
export function parseISO(value) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export const toISO = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function addDays(value, n) {
  const date = parseISO(value);
  date.setDate(date.getDate() + n);
  return toISO(date);
}

export const formatDate = (value, options = { month: "short", day: "numeric", year: "numeric" }) =>
  parseISO(value).toLocaleDateString(undefined, options);

export function formatTime(value) {
  if (!value) return "";
  const [h, m] = value.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function scheduleLabel(habit) {
  if (habit.weekdays.length === 7) return "Every day";
  return WEEKDAYS.filter((d) => habit.weekdays.includes(d.value)).map((d) => d.short).join(", ");
}

export function greeting(hour = new Date().getHours()) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Today's date (YYYY-MM-DD) in an IANA timezone – matches the server's notion of "today" for the user. */
export function todayInTimezone(timeZone) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return toISO(new Date());
  }
}
