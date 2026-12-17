from datetime import timedelta

from django.test import TestCase

from accounts.utils import user_today
from config.testing import client_for, log, make_habit, make_user
from habits.services import week_start


class GoalTests(TestCase):
    def setUp(self):
        self.user = make_user()
        self.api = client_for(self.user)
        self.today = user_today(self.user)
        self.monday = week_start(self.today)
        self.read = make_habit(self.user, "Read", category="reading")
        self.run = make_habit(self.user, "Run", category="fitness")

    def goal(self, **over):
        data = {"title": "Read 4 days", "habit": self.read.id, "target_count": 4}
        data.update(over)
        return self.api.post("/api/goals/", data, format="json")

    def test_progress_counts_distinct_days_this_week(self):
        res = self.goal()
        self.assertEqual(res.status_code, 201, res.data)
        log(self.read, self.monday, self.monday + timedelta(days=1))
        log(self.run, self.monday)  # different habit: not counted
        goal = self.api.get("/api/goals/").data[0]
        self.assertEqual(goal["progress"]["completed"], 2)
        self.assertEqual(goal["progress"]["percent"], 50)
        self.assertEqual(goal["progress"]["remaining"], 2)
        self.assertFalse(goal["progress"]["achieved"])

    def test_category_goal_and_any_goal(self):
        self.goal(title="Fitness", habit=None, category="fitness", target_count=2)
        self.goal(title="Anything", habit=None, category="", target_count=1)
        log(self.run, self.monday)
        log(self.read, self.monday)  # same date for both habits -> still one day
        goals = {g["title"]: g["progress"] for g in self.api.get("/api/goals/").data}
        self.assertEqual(goals["Fitness"]["completed"], 1)
        self.assertEqual(goals["Anything"]["completed"], 1)
        self.assertTrue(goals["Anything"]["achieved"])

    def test_previous_week_via_query(self):
        self.goal(target_count=2)
        last_week = self.monday - timedelta(days=3)
        log(self.read, last_week)
        data = self.api.get(f"/api/goals/?week={last_week}").data[0]
        self.assertEqual(data["progress"]["completed"], 1)
        self.assertEqual(self.api.get("/api/goals/").data[0]["progress"]["completed"], 0)

    def test_validation(self):
        self.assertEqual(self.goal(target_count=0).status_code, 400)
        self.assertEqual(self.goal(target_count=8).status_code, 400)
        self.assertEqual(self.goal(category="fitness").status_code, 400)  # habit and category together
        self.assertEqual(self.goal(title=" ").status_code, 400)

    def test_cannot_link_other_users_habit_or_see_their_goals(self):
        other = make_user("eve")
        theirs = make_habit(other, "Secret")
        self.assertEqual(self.goal(habit=theirs.id).status_code, 400)
        eve = client_for(other)
        gid = self.goal().data["id"]
        self.assertEqual(eve.get("/api/goals/").data, [])
        self.assertEqual(eve.delete(f"/api/goals/{gid}/").status_code, 404)

    def test_deleting_habit_deactivates_goal(self):
        gid = self.goal().data["id"]
        self.api.delete(f"/api/habits/{self.read.id}/")
        self.assertFalse(self.api.get(f"/api/goals/{gid}/").data["is_active"])

    def test_performance_series(self):
        self.goal(target_count=2)
        log(self.read, self.monday, self.monday + timedelta(days=1))
        perf = self.api.get("/api/goals/performance/").data
        self.assertEqual(len(perf["weekly"]), 8)
        self.assertEqual(len(perf["monthly"]), 6)
        self.assertEqual(perf["weekly"][-1]["percent"], 100)
        self.assertEqual(perf["weekly"][-1]["goals_met"], 1)
        self.assertIsNone(perf["weekly"][0]["percent"])  # goal did not exist yet
