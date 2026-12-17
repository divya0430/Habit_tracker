from datetime import timedelta

from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.utils import user_today
from habits.models import Habit, HabitLog
from habits.services import HabitHistory, calendar_level, daterange, week_start

from . import services


def _history(request):
    return HabitHistory(request.user, user_today(request.user))


def _int_param(request, name, default, lo, hi):
    try:
        value = int(request.query_params.get(name, default))
    except (TypeError, ValueError):
        return None
    return value if lo <= value <= hi else None


class DashboardView(APIView):
    def get(self, request):
        h = _history(request)
        today = h.today
        scheduled = h.scheduled_habits(today)
        rest_day = today in h.global_rest
        items = []
        for habit in scheduled:
            done = h.is_done(habit, today)
            items.append({
                "id": habit.id, "name": habit.name, "category": habit.category,
                "reminder_time": habit.reminder_time,
                "completed": done, "skipped": (not done) and h.is_skipped(habit, today),
                "current_streak": h.habit_streaks(habit)["current"],
            })
        expected = [i for i in items if not i["skipped"]]
        completed = sum(1 for i in expected if i["completed"])
        streaks = h.overall_streaks()

        start = week_start(today)
        week_days, week_expected, week_done = [], 0, 0
        for day in daterange(start, start + timedelta(days=6)):
            future = day > today
            e, d = (0, 0) if future else h.day_counts(day)
            planned = len(h.expected_habits(day)) if future else e
            week_expected += e
            week_done += d
            week_days.append({
                "date": day, "weekday": day.strftime("%a"), "is_today": day == today, "is_future": future,
                "scheduled": planned, "completed": d, "percent": services.pct(d, e), "rest_day": day in h.global_rest,
            })

        recent = HabitLog.objects.filter(habit__user=request.user).select_related("habit").order_by("-created_at")[:8]
        user = request.user
        return Response({
            "user": {"name": user.first_name or user.username},
            "date": today,
            "rest_day": rest_day,
            "habit_count": len(Habit.objects.filter(user=user, deleted_on__isnull=True)),
            "today": {
                "scheduled": len(expected), "completed": completed, "pending": len(expected) - completed,
                "skipped": len(items) - len(expected), "percent": services.pct(completed, len(expected)) or 0,
                "habits": items,
            },
            "streaks": {"current": streaks["current"], "longest": streaks["longest"]},
            "week": {
                "start": start, "days": week_days, "scheduled": week_expected, "completed": week_done,
                "percent": services.pct(week_done, week_expected) or 0,
            },
            "recent_activity": [
                {"id": log.id, "habit": log.habit.name, "category": log.habit.category,
                 "date": log.date, "completed_at": log.created_at}
                for log in recent
            ],
        })


class CalendarView(APIView):
    """Heatmap data for one year, overall or for a single habit."""

    def get(self, request):
        h = _history(request)
        today = h.today
        year = _int_param(request, "year", today.year, 2000, today.year + 1)
        if year is None:
            return Response({"detail": "Invalid year."}, status=400)
        habit = None
        if request.query_params.get("habit"):
            habit = h.habit_by_id.get(_int_param(request, "habit", 0, 1, 2**62))
            if habit is None:
                return Response({"detail": "Habit not found."}, status=404)

        first, last = services.year_bounds(year)
        days, active, total = [], 0, 0
        for day in daterange(first, last):
            if habit:
                count = 1 if h.is_done(habit, day) else 0
                expected = 1 if habit.is_scheduled_on(day) and not h.is_skipped(habit, day) else 0
                skipped = habit.is_scheduled_on(day) and h.is_skipped(habit, day)
            else:
                count = len(h.logs_by_date.get(day, ()))
                expected = len(h.expected_habits(day))
                skipped = day in h.global_rest
            if count or skipped:
                days.append({
                    "date": day, "count": count, "expected": expected,
                    "level": calendar_level(count, expected), "skipped": bool(skipped) and not count,
                })
            if count:
                active += 1
                total += count

        streaks = h.habit_streaks(habit) if habit else h.overall_streaks()
        years = {today.year}
        years.update(d.year for d in h.logs_by_date)
        years.update(x.start_date.year for x in h.habits)
        return Response({
            "year": year, "today": today, "habit": habit.id if habit else None, "years": sorted(years),
            "days": days,
            "summary": {
                "active_days": active, "total_completions": total,
                "current_streak": streaks["current"], "longest_streak": streaks["longest"],
            },
        })


class StreaksView(APIView):
    def get(self, request):
        h = _history(request)
        overall = h.overall_streaks()
        habits = []
        for habit in Habit.objects.filter(user=request.user, deleted_on__isnull=True):
            s = h.habit_streaks(habit)
            habits.append({"id": habit.id, "name": habit.name, "category": habit.category,
                           "current": s["current"], "longest": s["longest"],
                           "completions": len(h.logs_by_habit.get(habit.id, ()))})
        return Response({
            "overall": {
                **overall, "active_days": len(h.logs_by_date),
                "total_completions": sum(len(v) for v in h.logs_by_date.values()),
            },
            "habits": habits,
            "definitions": {
                "overall": "Consecutive days with at least one completed habit. Finishing several habits on one day still counts as one day.",
                "habit": "Consecutive scheduled days a single habit was completed. Rest days, skips and unscheduled days neither add to nor break it.",
            },
        })


class AnalyticsView(APIView):
    def get(self, request):
        window = _int_param(request, "range", 30, 7, 365)
        if window is None:
            return Response({"detail": "range must be between 7 and 365 days."}, status=400)
        h = _history(request)
        breakdown = services.window_breakdown(h, window)
        return Response({
            "range": window,
            "daily": services.daily_series(h, min(window, 90)),
            "weekly": services.weekly_series(h, 12),
            "monthly": services.monthly_series(h, 6),
            **breakdown,
        })
