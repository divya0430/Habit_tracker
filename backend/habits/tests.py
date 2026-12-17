from datetime import date, timedelta

from django.db import IntegrityError, transaction
from django.test import TestCase

from accounts.utils import user_today
from config.testing import client_for, log, make_habit, make_user
from habits.models import HabitLog, SkipDay
from habits.services import HabitHistory

TODAY = date(2026, 3, 20)  # a Friday


def d(n):
    """Date ``n`` days before TODAY."""
    return TODAY - timedelta(days=n)


class StreakTests(TestCase):
    def setUp(self):
        self.user = make_user()

    def hist(self):
        return HabitHistory(self.user, TODAY)

    def test_simple_run_including_today(self):
        h = make_habit(self.user)
        log(h, d(2), d(1), d(0))
        self.assertEqual(self.hist().habit_streaks(h), {"current": 3, "longest": 3})

    def test_pending_today_does_not_break_streak(self):
        h = make_habit(self.user)
        log(h, d(2), d(1))
        self.assertEqual(self.hist().habit_streaks(h)["current"], 2)
        self.assertEqual(self.hist().overall_streaks()["current"], 2)

    def test_missed_day_breaks_streak_but_keeps_longest(self):
        h = make_habit(self.user)
        log(h, d(5), d(4), d(3), d(0))  # missed d(2), d(1)
        self.assertEqual(self.hist().habit_streaks(h), {"current": 1, "longest": 3})

    def test_several_habits_one_day_count_once(self):
        a, b, c = (make_habit(self.user, n) for n in "abc")
        for habit in (a, b, c):
            log(habit, d(2), d(1), d(0))
        overall = self.hist().overall_streaks()
        self.assertEqual(overall, {"current": 3, "longest": 3})  # not 9

    def test_habit_skip_preserves_streak_without_adding(self):
        h = make_habit(self.user)
        log(h, d(3), d(2), d(0))
        SkipDay.objects.create(user=self.user, habit=h, date=d(1))
        self.assertEqual(self.hist().habit_streaks(h), {"current": 3, "longest": 3})

    def test_global_rest_day_preserves_overall_and_habit_streaks(self):
        a, b = make_habit(self.user, "a"), make_habit(self.user, "b")
        log(a, d(3), d(2), d(0))
        log(b, d(3), d(2), d(0))
        SkipDay.objects.create(user=self.user, habit=None, date=d(1))
        self.assertEqual(self.hist().overall_streaks()["current"], 3)
        self.assertEqual(self.hist().habit_streaks(a)["current"], 3)

    def test_skipped_days_are_not_completions(self):
        h = make_habit(self.user, start_date=d(3))
        for n in range(0, 4):
            SkipDay.objects.create(user=self.user, habit=h, date=d(n))
        self.assertEqual(self.hist().habit_streaks(h), {"current": 0, "longest": 0})
        self.assertEqual(self.hist().overall_streaks(), {"current": 0, "longest": 0})

    def test_weekday_schedule_ignores_unscheduled_days(self):
        h = make_habit(self.user, weekdays=[0, 2, 4])  # Mon, Wed, Fri
        log(h, date(2026, 3, 16), date(2026, 3, 18), date(2026, 3, 20))
        self.assertEqual(self.hist().habit_streaks(h), {"current": 3, "longest": 3})

    def test_missed_scheduled_weekday_breaks(self):
        h = make_habit(self.user, weekdays=[0, 2, 4])
        log(h, date(2026, 3, 16), date(2026, 3, 20))  # missed Wednesday
        self.assertEqual(self.hist().habit_streaks(h), {"current": 1, "longest": 1})

    def test_overall_streak_breaks_when_expected_habit_missed(self):
        a = make_habit(self.user, "a")
        log(a, d(3), d(2), d(0))  # d(1) missed
        self.assertEqual(self.hist().overall_streaks(), {"current": 1, "longest": 2})

    def test_deleted_habit_history_still_counts(self):
        h = make_habit(self.user)
        log(h, d(3), d(2), d(1))
        h.deleted_on = d(0)
        h.save()
        self.assertEqual(self.hist().overall_streaks()["current"], 3)

    def test_habit_not_scheduled_before_start_date(self):
        h = make_habit(self.user, start_date=d(0))
        self.assertFalse(h.is_scheduled_on(d(1)))
        self.assertEqual(self.hist().overall_status(d(1)), "neutral")


class ConstraintTests(TestCase):
    def test_duplicate_log_blocked_by_database(self):
        user = make_user()
        h = make_habit(user)
        HabitLog.objects.create(habit=h, date=TODAY)
        with self.assertRaises(IntegrityError), transaction.atomic():
            HabitLog.objects.create(habit=h, date=TODAY)

    def test_duplicate_skip_blocked_by_database(self):
        user = make_user()
        SkipDay.objects.create(user=user, date=TODAY)
        with self.assertRaises(IntegrityError), transaction.atomic():
            SkipDay.objects.create(user=user, date=TODAY)


class HabitApiTests(TestCase):
    def setUp(self):
        self.user = make_user("alice")
        self.api = client_for(self.user)
        self.today = user_today(self.user)

    def create(self, **over):
        data = {"name": "Read", "category": "reading", "frequency": "daily"}
        data.update(over)
        return self.api.post("/api/habits/", data, format="json")

    def test_create_edit_delete_flow(self):
        res = self.create(description="20 pages", reminder_time="07:30")
        self.assertEqual(res.status_code, 201, res.data)
        hid = res.data["id"]
        self.assertEqual(res.data["weekly_target"], 7)
        self.assertEqual(res.data["reminder_time"], "07:30:00")
        self.assertTrue(res.data["scheduled_today"])
        self.assertEqual(res.data["start_date"], str(self.today))

        res = self.api.patch(f"/api/habits/{hid}/", {"name": "Read more", "frequency": "weekdays", "weekdays": [0, 1, 2], "reminder_time": None}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["weekdays"], [0, 1, 2])
        self.assertEqual(res.data["weekly_target"], 3)  # clamped to the new schedule
        self.assertIsNone(res.data["reminder_time"])

        self.assertEqual(self.api.delete(f"/api/habits/{hid}/").status_code, 204)
        self.assertEqual(self.api.get("/api/habits/").data, [])
        self.assertEqual(self.api.get(f"/api/habits/{hid}/").status_code, 404)

    def test_validation(self):
        self.assertEqual(self.create(name="  ").status_code, 400)
        self.assertEqual(self.create(category="nonsense").status_code, 400)
        self.assertEqual(self.create(frequency="weekdays", weekdays=[]).status_code, 400)
        self.assertEqual(self.create(frequency="weekdays", weekdays=[1, 2], weekly_target=3).status_code, 400)
        self.assertEqual(self.create(weekly_target=8).status_code, 400)
        self.assertEqual(self.create().status_code, 201)
        self.assertEqual(self.create(name="read").status_code, 400)  # duplicate, case-insensitive

    def test_name_can_be_reused_after_delete(self):
        hid = self.create().data["id"]
        self.api.delete(f"/api/habits/{hid}/")
        self.assertEqual(self.create().status_code, 201)

    def test_completion_is_idempotent_and_undoable(self):
        hid = self.create().data["id"]
        first = self.api.post(f"/api/habits/{hid}/complete/")
        second = self.api.post(f"/api/habits/{hid}/complete/")
        self.assertEqual((first.status_code, second.status_code), (201, 200))
        self.assertEqual(HabitLog.objects.filter(habit_id=hid).count(), 1)
        self.assertTrue(second.data["habit"]["completed_today"])
        self.assertEqual(second.data["habit"]["current_streak"], 1)
        undo = self.api.delete(f"/api/habits/{hid}/complete/")
        self.assertFalse(undo.data["habit"]["completed_today"])
        self.assertEqual(HabitLog.objects.count(), 0)

    def test_cannot_complete_future_or_before_start(self):
        hid = self.create().data["id"]
        future = str(self.today + timedelta(days=1))
        self.assertEqual(self.api.post(f"/api/habits/{hid}/complete/", {"date": future}, format="json").status_code, 400)
        before = str(self.today - timedelta(days=1))
        self.assertEqual(self.api.post(f"/api/habits/{hid}/complete/", {"date": before}, format="json").status_code, 400)
        self.assertEqual(self.api.post(f"/api/habits/{hid}/complete/", {"date": "garbage"}, format="json").status_code, 400)

    def test_backfill_with_earlier_start_date(self):
        start = str(self.today - timedelta(days=5))
        hid = self.create(start_date=start).data["id"]
        for n in (3, 2, 1):
            self.api.post(f"/api/habits/{hid}/complete/", {"date": str(self.today - timedelta(days=n))}, format="json")
        res = self.api.get(f"/api/habits/{hid}/").data
        self.assertEqual(res["current_streak"], 3)
        self.assertEqual(res["completed_total"], 3)

    def test_soft_delete_preserves_history_in_calendar(self):
        hid = self.create().data["id"]
        self.api.post(f"/api/habits/{hid}/complete/")
        self.api.delete(f"/api/habits/{hid}/")
        cal = self.api.get("/api/calendar/").data
        self.assertEqual(cal["summary"]["total_completions"], 1)
        self.assertEqual(HabitLog.objects.count(), 1)

    def test_other_users_cannot_see_or_touch_my_habits(self):
        hid = self.create().data["id"]
        self.api.post(f"/api/habits/{hid}/complete/")
        eve = client_for(make_user("eve"))
        self.assertEqual(eve.get("/api/habits/").data, [])
        for method, url in [("get", f"/api/habits/{hid}/"), ("patch", f"/api/habits/{hid}/"),
                            ("delete", f"/api/habits/{hid}/"), ("post", f"/api/habits/{hid}/complete/"),
                            ("get", f"/api/calendar/?habit={hid}")]:
            self.assertEqual(getattr(eve, method)(url).status_code, 404, (method, url))
        res = eve.post("/api/skips/", {"habit": hid, "date": str(self.today)}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(eve.get("/api/dashboard/").data["today"]["scheduled"], 0)
        self.assertEqual(eve.get("/api/calendar/").data["summary"]["total_completions"], 0)


class SkipApiTests(TestCase):
    def setUp(self):
        self.user = make_user()
        self.api = client_for(self.user)
        self.today = user_today(self.user)
        self.habit = make_habit(self.user, start_date=self.today - timedelta(days=10))

    def test_plan_rest_day_and_list_separately(self):
        res = self.api.post("/api/skips/", {"date": str(self.today + timedelta(days=2)), "reason": "Trip"}, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.api.post("/api/skips/", {"habit": self.habit.id, "date": str(self.today)}, format="json")
        self.assertEqual(len(self.api.get("/api/skips/").data), 2)
        self.assertEqual(len(self.api.get("/api/skips/?scope=global").data), 1)
        self.assertEqual(len(self.api.get("/api/skips/?scope=habit").data), 1)
        sid = res.data["id"]
        self.assertEqual(self.api.delete(f"/api/skips/{sid}/").status_code, 204)

    def test_duplicates_rejected(self):
        body = {"date": str(self.today)}
        self.assertEqual(self.api.post("/api/skips/", body, format="json").status_code, 201)
        self.assertEqual(self.api.post("/api/skips/", body, format="json").status_code, 400)

    def test_cannot_skip_completed_habit_and_completing_removes_skip(self):
        self.api.post(f"/api/habits/{self.habit.id}/complete/")
        res = self.api.post("/api/skips/", {"habit": self.habit.id, "date": str(self.today)}, format="json")
        self.assertEqual(res.status_code, 400)
        yesterday = self.today - timedelta(days=1)
        self.api.post("/api/skips/", {"habit": self.habit.id, "date": str(yesterday)}, format="json")
        self.api.post(f"/api/habits/{self.habit.id}/complete/", {"date": str(yesterday)}, format="json")
        self.assertFalse(SkipDay.objects.filter(habit=self.habit, date=yesterday).exists())

    def test_skip_keeps_dashboard_percent_and_streak(self):
        for n in (3, 2):
            log(self.habit, self.today - timedelta(days=n))
        self.api.post("/api/skips/", {"habit": self.habit.id, "date": str(self.today - timedelta(days=1))}, format="json")
        log(self.habit, self.today)
        dash = self.api.get("/api/dashboard/").data
        self.assertEqual(dash["streaks"]["current"], 3)
        self.assertEqual(dash["today"]["percent"], 100)

    def test_rest_day_today_excludes_habits_from_expected(self):
        self.api.post("/api/skips/", {"date": str(self.today)}, format="json")
        dash = self.api.get("/api/dashboard/").data
        self.assertTrue(dash["rest_day"])
        self.assertEqual(dash["today"]["scheduled"], 0)
        self.assertEqual(dash["today"]["skipped"], 1)
