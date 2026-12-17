import { useEffect, useRef } from "react";
import { remindersApi } from "../services/endpoints";
import { useToast } from "../context/ToastContext";

export const NOTIFY_KEY = "habitflow.notify"; // "off" disables reminders on this device
const FIRED_KEY = "habitflow.fired";
const POLL_MS = 60_000;

export const notificationsSupported = () => typeof window !== "undefined" && "Notification" in window;
export const remindersEnabledLocally = () => localStorage.getItem(NOTIFY_KEY) !== "off";

function loadFired(today) {
  try {
    const saved = JSON.parse(localStorage.getItem(FIRED_KEY) || "{}");
    return saved.date === today ? saved : { date: today, ids: [] };
  } catch {
    return { date: today, ids: [] };
  }
}

/**
 * Polls the server for habits that still need doing and whose reminder time has passed, then shows an
 * in-app toast and (if permitted) a browser notification — once per reminder per day.
 * This only runs while HabitFlow is open in a tab. There is no server-side push.
 */
export function useReminderNotifier(enabled) {
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useEffect(() => {
    if (!enabled) return undefined;
    let stopped = false;

    const check = async () => {
      const canNotify = notificationsSupported() && Notification.permission === "granted";
      if (document.hidden && !canNotify) return;
      if (!remindersEnabledLocally()) return;
      try {
        const { date, results } = await remindersApi.pending();
        if (stopped) return;
        const fired = loadFired(date);
        for (const reminder of results.filter((r) => r.due && !fired.ids.includes(r.id))) {
          fired.ids.push(reminder.id);
          const message = `Time for “${reminder.habit_name}”. It's still pending today.`;
          toastRef.current.info(message);
          if (canNotify) {
            new Notification("HabitFlow reminder", { body: message, tag: `habit-${reminder.habit}-${date}` });
          }
        }
        localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
      } catch {
        /* a failed poll is retried on the next tick; nothing to show */
      }
    };

    check();
    const timer = setInterval(check, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [enabled]);
}
