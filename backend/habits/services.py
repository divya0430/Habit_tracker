"""Streak and schedule logic. Everything is *derived* from stored records – no counters are incremented.

Definitions
-----------
A habit is *scheduled* on a date if the date is on/after its start date, before it was deleted, and
its weekday is in the schedule. A scheduled habit is *skipped* when the user planned a rest day for
all habits or for that habit. A habit is *expected* when it is scheduled and not skipped.

Per-habit day status:   done | missed | skipped | off (not scheduled)
Overall day status:     done    – at least one habit completed (ten completions still count as ONE day)
                        missed  – something was expected, nothing completed
                        neutral – nothing expected (no schedule, or every scheduled habit skipped)

Streak: walk forward through the days; ``done`` adds 1, ``missed`` resets to 0, everything else is
neutral and neither adds nor breaks. Today never breaks a streak while it is still pending.
"""
from collections import defaultdict
from datetime import timedelta

from .models import Habit, HabitLog, SkipDay


def week_start(day):
    """Weeks run Monday–Sunday."""
    return day - timedelta(days=day.weekday())


def daterange(start, end):
    """Inclusive range of dates."""
    day = start
    while day <= end:
        yield day
        day += timedelta(days=1)


def calendar_level(count, expected):
    """Heatmap intensity 0–4 from how much of the day's plan was completed."""
    if count <= 0:
        return 0
    ratio = count / max(expected, count)
    if ratio <= 0.25:
        return 1
    if ratio <= 0.5:
        return 2
    if ratio <= 0.75:
        return 3
    return 4


class HabitHistory:
    """Loads a user's complete history once, then answers questions in memory."""

    def __init__(self, user, today):
        self.user = user
        self.today = today
        self.habits = list(Habit.objects.filter(user=user))  # includes soft-deleted habits
        self.habit_by_id = {h.id: h for h in self.habits}
        self.logs_by_date = defaultdict(set)
        self.logs_by_habit = defaultdict(set)
        for habit_id, day in HabitLog.objects.filter(habit__user=user).values_list("habit_id", "date"):
            self.logs_by_date[day].add(habit_id)
            self.logs_by_habit[habit_id].add(day)
        self.global_rest = set()
        self.habit_skips = defaultdict(set)
        for habit_id, day in SkipDay.objects.filter(user=user).values_list("habit_id", "date"):
            if habit_id is None:
                self.global_rest.add(day)
            else:
                self.habit_skips[habit_id].add(day)

    # -- schedule ---------------------------------------------------------------
    def is_skipped(self, habit, day):
        return day in self.global_rest or day in self.habit_skips.get(habit.id, ())

    def scheduled_habits(self, day):
        return [h for h in self.habits if h.is_scheduled_on(day)]

    def expected_habits(self, day):
        return [h for h in self.scheduled_habits(day) if not self.is_skipped(h, day)]

    def is_done(self, habit, day):
        return day in self.logs_by_habit.get(habit.id, ())

    # -- day statuses -------------------------------------------------------------
    def habit_status(self, habit, day):
        if self.is_done(habit, day):
            return "done"
        if not habit.is_scheduled_on(day):
            return "off"
        if self.is_skipped(habit, day):
            return "skipped"
        return "missed"

    def overall_status(self, day):
        if self.logs_by_date.get(day):
            return "done"
        return "missed" if self.expected_habits(day) else "neutral"

    # -- streaks ------------------------------------------------------------------
    def _streaks(self, first_day, status_fn):
        if first_day is None or first_day > self.today:
            return {"current": 0, "longest": 0}
        run = longest = 0
        for day in daterange(first_day, self.today):
            status = status_fn(day)
            if status == "done":
                run += 1
                longest = max(longest, run)
            elif status == "missed" and day != self.today:
                run = 0
        return {"current": run, "longest": longest}

    def overall_streaks(self):
        candidates = [h.start_date for h in self.habits] + list(self.logs_by_date)
        return self._streaks(min(candidates) if candidates else None, self.overall_status)

    def habit_streaks(self, habit):
        logs = self.logs_by_habit.get(habit.id, set())
        first = min([habit.start_date, *logs])
        return self._streaks(first, lambda day: self.habit_status(habit, day))

    # -- counts -------------------------------------------------------------------
    def week_done_count(self, habit, day):
        start = week_start(day)
        end = start + timedelta(days=6)
        return sum(1 for d in self.logs_by_habit.get(habit.id, ()) if start <= d <= end)

    def day_counts(self, day):
        """(expected, done_among_expected) for percentage calculations."""
        expected = self.expected_habits(day)
        done = sum(1 for h in expected if self.is_done(h, day))
        return len(expected), done
