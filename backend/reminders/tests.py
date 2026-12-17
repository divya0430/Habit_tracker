from datetime import time

from django.test import TestCase

from accounts.utils import user_today
from config.testing import client_for, log, make_habit, make_user
from habits.models import SkipDay
from reminders.models import Reminder


class ReminderTests(TestCase):
    def setUp(self):
        self.user = make_user()
        self.api = client_for(self.user)
        self.habit = make_habit(self.user, "Stretch")

    def test_crud_and_uniqueness(self):
        res = self.api.post("/api/reminders/", {"habit": self.habit.id, "time": "06:45"}, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        rid = res.data["id"]
        self.assertTrue(res.data["enabled"])
        again = self.api.post("/api/reminders/", {"habit": self.habit.id, "time": "07:00"}, format="json")
        self.assertEqual(again.status_code, 400)
        patch = self.api.patch(f"/api/reminders/{rid}/", {"enabled": False, "time": "08:00"}, format="json")
        self.assertFalse(patch.data["enabled"])
        self.assertEqual(patch.data["time"], "08:00:00")
        self.assertEqual(self.api.delete(f"/api/reminders/{rid}/").status_code, 204)

    def test_reminder_set_from_habit_form(self):
        res = self.api.post("/api/habits/", {"name": "Walk", "reminder_time": "18:00"}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(Reminder.objects.get(habit_id=res.data["id"]).time, time(18, 0))

    def test_pending_only_lists_open_habits(self):
        Reminder.objects.create(habit=self.habit, time=time(0, 0))  # always already "due"
        done = make_habit(self.user, "Done")
        Reminder.objects.create(habit=done, time=time(0, 0))
        log(done, user_today(self.user))
        skipped = make_habit(self.user, "Skipped")
        Reminder.objects.create(habit=skipped, time=time(0, 0))
        SkipDay.objects.create(user=self.user, habit=skipped, date=user_today(self.user))
        off = make_habit(self.user, "Off")
        Reminder.objects.create(habit=off, time=time(0, 0), enabled=False)
        data = self.api.get("/api/reminders/pending/").data
        self.assertEqual([r["habit_name"] for r in data["results"]], ["Stretch"])
        self.assertTrue(data["results"][0]["due"])
        self.assertRegex(data["now"], r"^\d\d:\d\d$")

    def test_privacy(self):
        mine = Reminder.objects.create(habit=self.habit, time=time(9, 0))
        eve = client_for(make_user("eve"))
        self.assertEqual(eve.get("/api/reminders/").data, [])
        self.assertEqual(eve.patch(f"/api/reminders/{mine.id}/", {"enabled": False}, format="json").status_code, 404)
        res = eve.post("/api/reminders/", {"habit": self.habit.id, "time": "09:00"}, format="json")
        self.assertEqual(res.status_code, 400)
