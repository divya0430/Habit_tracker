from datetime import date, timedelta

from goals.services import month_start_offset
from habits.models import Category
from habits.services import daterange, week_start


def pct(done, total):
    return round(done / total * 100) if total else None


def daily_series(history, days):
    out = []
    for day in daterange(history.today - timedelta(days=days - 1), history.today):
        expected, done = history.day_counts(day)
        out.append({"date": day, "scheduled": expected, "completed": done, "percent": pct(done, expected)})
    return out


def weekly_series(history, weeks=12):
    out = []
    this_week = week_start(history.today)
    for i in range(weeks - 1, -1, -1):
        start = this_week - timedelta(weeks=i)
        expected = done = 0
        for day in daterange(start, min(start + timedelta(days=6), history.today)):
            e, d = history.day_counts(day)
            expected += e
            done += d
        out.append({"week_start": start, "scheduled": expected, "completed": done, "percent": pct(done, expected)})
    return out


def monthly_series(history, months=6):
    out = []
    for i in range(months - 1, -1, -1):
        first = month_start_offset(history.today, i)
        nxt = month_start_offset(first.replace(day=28) + timedelta(days=7), 0)
        last = min(nxt - timedelta(days=1), history.today)
        expected = done = 0
        for day in daterange(first, last):
            e, d = history.day_counts(day)
            expected += e
            done += d
        out.append({"month": first.strftime("%Y-%m"), "scheduled": expected, "completed": done, "percent": pct(done, expected)})
    return out


def window_breakdown(history, days):
    """Per-habit and per-category consistency over the last ``days`` days."""
    start = history.today - timedelta(days=days - 1)
    per_habit = {}
    for day in daterange(start, history.today):
        for habit in history.expected_habits(day):
            row = per_habit.setdefault(habit.id, {"scheduled": 0, "completed": 0})
            row["scheduled"] += 1
            row["completed"] += 1 if history.is_done(habit, day) else 0

    habits = []
    categories = {c: {"scheduled": 0, "completed": 0} for c in Category.values}
    for hid, row in per_habit.items():
        habit = history.habit_by_id[hid]
        habits.append({
            "id": hid, "name": habit.name, "category": habit.category, **row,
            "percent": pct(row["completed"], row["scheduled"]),
            "current_streak": history.habit_streaks(habit)["current"],
        })
        categories[habit.category]["scheduled"] += row["scheduled"]
        categories[habit.category]["completed"] += row["completed"]

    habits.sort(key=lambda h: (-h["percent"], -h["scheduled"], h["name"].lower()))
    n = len(habits)
    most = habits[: min(3, (n + 1) // 2)]
    least = list(reversed(habits[n - min(3, n // 2):])) if n > 1 else []
    cat_rows = [
        {"category": c, **row, "percent": pct(row["completed"], row["scheduled"])}
        for c, row in categories.items() if row["scheduled"]
    ]
    total_s = sum(h["scheduled"] for h in habits)
    total_c = sum(h["completed"] for h in habits)
    return {
        "habits": habits, "most_consistent": most, "least_consistent": least, "categories": cat_rows,
        "overall": {"scheduled": total_s, "completed": total_c, "percent": pct(total_c, total_s)},
    }


def year_bounds(year):
    return date(year, 1, 1), date(year, 12, 31)
