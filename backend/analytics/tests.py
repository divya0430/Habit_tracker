from datetime import timedelta

from django.test import TestCase

from accounts.utils import user_today
from config.testing import client_for, log, make_habit, make_user
from habits.models import SkipDay


class AnalyticsTests(TestCase):
    def setUp(self):
        self.user = make_user()
        self.api = client_for(self.user)
        self.today = user_today(self.user)
        start = self.today - timedelta(days=29)
        self.read = make_habit(self.user, "Read", start_date=start, category="reading")
        self.run = make_habit(self.user, "Run", start_date=start, category="fitness")

    def day(self, n):
        return self.today - timedelta(days=n)

    def test_dashboard_numbers_come_from_records(self):
        log(self.read, self.today)
        dash = self.api.get("/api/dashboard/").data
        self.assertEqual(dash["today"]["scheduled"], 2)
        self.assertEqual(dash["today"]["completed"], 1)
        self.assertEqual(dash["today"]["pending"], 1)
        self.assertEqual(dash["today"]["percent"], 50)
        self.assertEqual(dash["streaks"]["current"], 1)
        self.assertEqual(len(dash["week"]["days"]), 7)
        self.assertEqual(dash["recent_activity"][0]["habit"], "Read")

    def test_empty_account(self):
        api = client_for(make_user("newbie"))
        dash = api.get("/api/dashboard/").data
        self.assertEqual(dash["habit_count"], 0)
        self.assertEqual(dash["today"]["percent"], 0)
        self.assertEqual(api.get("/api/analytics/").data["overall"]["percent"], None)
        self.assertEqual(api.get("/api/calendar/").data["days"], [])

    def test_calendar_counts_levels_and_summary(self):
        log(self.read, self.day(2), self.day(1), self.today)
        log(self.run, self.day(1))
        SkipDay.objects.create(user=self.user, date=self.day(3))
        SkipDay.objects.create(user=self.user, date=self.today + timedelta(days=1))  # planned future rest day
        cal = self.api.get(f"/api/calendar/?year={self.today.year}").data
        by_date = {str(x["date"]): x for x in cal["days"]}
        self.assertEqual(by_date[str(self.day(1))]["count"], 2)
        self.assertEqual(by_date[str(self.day(1))]["level"], 4)
        self.assertEqual(by_date[str(self.day(2))]["count"], 1)
        self.assertEqual(by_date[str(self.day(2))]["level"], 2)
        self.assertTrue(by_date[str(self.day(3))]["skipped"])
        self.assertEqual(cal["summary"]["active_days"], 3)
        self.assertEqual(cal["summary"]["total_completions"], 4)
        self.assertEqual(cal["summary"]["current_streak"], 3)  # skip day bridged, multi-habit day counted once

    def test_habit_calendar_and_year_navigation(self):
        log(self.read, self.day(1), self.today)
        cal = self.api.get(f"/api/calendar/?habit={self.read.id}").data
        self.assertEqual(cal["summary"]["total_completions"], 2)
        self.assertEqual(cal["summary"]["current_streak"], 2)
        self.assertIn(self.today.year, cal["years"])
        prev = self.api.get(f"/api/calendar/?year={self.today.year - 1}").data
        self.assertEqual(prev["days"], [])
        self.assertEqual(self.api.get("/api/calendar/?year=abc").status_code, 400)
        self.assertEqual(self.api.get("/api/calendar/?habit=999999").status_code, 404)

    def test_streaks_endpoint_separates_overall_and_habit(self):
        log(self.read, self.day(1), self.today)
        log(self.run, self.today)
        data = self.api.get("/api/streaks/").data
        self.assertEqual(data["overall"]["current"], 2)
        self.assertEqual(data["overall"]["total_completions"], 3)
        by_name = {h["name"]: h for h in data["habits"]}
        self.assertEqual(by_name["Read"]["current"], 2)
        self.assertEqual(by_name["Run"]["current"], 1)

    def test_analytics_aggregates(self):
        log(self.read, *[self.day(n) for n in range(0, 10)])  # 10 of 30 for Read
        log(self.run, self.day(0), self.day(1))  # 2 of 30 for Run
        data = self.api.get("/api/analytics/?range=30").data
        habits = {h["name"]: h for h in data["habits"]}
        self.assertEqual(habits["Read"]["completed"], 10)
        self.assertEqual(habits["Read"]["scheduled"], 30)
        self.assertEqual(habits["Run"]["completed"], 2)
        self.assertEqual(data["overall"], {"scheduled": 60, "completed": 12, "percent": 20})
        self.assertEqual(data["most_consistent"][0]["name"], "Read")
        self.assertEqual(data["least_consistent"][0]["name"], "Run")
        cats = {c["category"]: c["percent"] for c in data["categories"]}
        self.assertEqual(cats, {"reading": 33, "fitness": 7})
        self.assertEqual(len(data["daily"]), 30)
        self.assertEqual(len(data["weekly"]), 12)
        self.assertEqual(len(data["monthly"]), 6)
        self.assertEqual(data["daily"][-1]["percent"], 100)
        self.assertEqual(self.api.get("/api/analytics/?range=3").status_code, 400)

    def test_skipped_days_excluded_from_percentages(self):
        SkipDay.objects.create(user=self.user, date=self.day(1))
        data = self.api.get("/api/analytics/?range=7").data
        self.assertEqual(data["overall"]["scheduled"], 12)  # 14 - 2 skipped
