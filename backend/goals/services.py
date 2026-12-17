from datetime import timedelta

from habits.services import HabitHistory, daterange, week_start


def goal_done_days(goal, history):
    """Distinct dates with a completion that qualifies for the goal."""
    if goal.habit_id:
        habit_ids = {goal.habit_id}
    elif goal.category:
        habit_ids = {h.id for h in history.habits if h.category == goal.category}
    else:
        habit_ids = {h.id for h in history.habits}
    days = set()
    for hid in habit_ids:
        days |= history.logs_by_habit.get(hid, set())
    return days


def goal_progress(goal, history, any_day):
    start = week_start(any_day)
    end = start + timedelta(days=6)
    completed = sum(1 for d in goal_done_days(goal, history) if start <= d <= end)
    target = goal.target_count
    return {
        "week_start": start,
        "week_end": end,
        "completed": completed,
        "target": target,
        "remaining": max(target - completed, 0),
        "percent": min(round(completed / target * 100), 100),
        "achieved": completed >= target,
    }


def month_start_offset(day, offset):
    """First day of the month ``offset`` months before ``day``'s month."""
    index = day.year * 12 + (day.month - 1) - offset
    return day.replace(year=index // 12, month=index % 12 + 1, day=1)


def performance(goals, history):
    """Weekly (last 8 weeks) and monthly (last 6 months) goal performance.

    Weekly score = sum(min(completed, target)) / sum(target) over goals that existed that week.
    Monthly score averages the weekly scores of weeks starting in that month.
    """
    today = history.today
    this_week = week_start(today)
    weekly = []
    for i in range(7, -1, -1):
        start = this_week - timedelta(weeks=i)
        done = target = met = count = 0
        for goal in goals:
            created = goal.created_at.date()
            if created > start + timedelta(days=6):
                continue
            p = goal_progress(goal, history, start)
            done += min(p["completed"], p["target"])
            target += p["target"]
            met += 1 if p["achieved"] else 0
            count += 1
        weekly.append({
            "week_start": start, "goals": count, "goals_met": met,
            "percent": round(done / target * 100) if target else None,
        })
    monthly = []
    for i in range(5, -1, -1):
        first = month_start_offset(today, i)
        scores = []
        for start in (this_week - timedelta(weeks=n) for n in range(0, 30)):
            if start.year == first.year and start.month == first.month:
                done = target = 0
                for goal in goals:
                    if goal.created_at.date() > start + timedelta(days=6):
                        continue
                    p = goal_progress(goal, history, start)
                    done += min(p["completed"], p["target"])
                    target += p["target"]
                if target:
                    scores.append(done / target * 100)
        monthly.append({
            "month": first.strftime("%Y-%m"),
            "percent": round(sum(scores) / len(scores)) if scores else None,
        })
    return {"weekly": weekly, "monthly": monthly}
