from django.test import TestCase
from rest_framework.test import APIClient

from config.testing import client_for, make_user


class AuthTests(TestCase):
    def setUp(self):
        self.api = APIClient()

    def register(self, **over):
        data = {"username": "sam", "email": "sam@example.com", "password": "Correct-horse-9", "first_name": "Sam",
                "timezone": "Asia/Kolkata"}
        data.update(over)
        return self.api.post("/api/auth/register/", data, format="json")

    def test_register_login_me_logout(self):
        res = self.register()
        self.assertEqual(res.status_code, 201)
        self.assertIn("token", res.data)
        self.assertEqual(res.data["user"]["timezone"], "Asia/Kolkata")

        login = self.api.post("/api/auth/login/", {"username": "sam@example.com", "password": "Correct-horse-9"}, format="json")
        self.assertEqual(login.status_code, 200)  # email login works

        auth = APIClient()
        auth.credentials(HTTP_AUTHORIZATION=f"Token {login.data['token']}")
        self.assertEqual(auth.get("/api/auth/me/").data["username"], "sam")
        self.assertEqual(auth.post("/api/auth/logout/").status_code, 204)
        self.assertEqual(auth.get("/api/auth/me/").status_code, 401)

    def test_password_is_hashed(self):
        self.register()
        from django.contrib.auth import get_user_model
        self.assertTrue(get_user_model().objects.get(username="sam").password.startswith("pbkdf2_"))

    def test_weak_and_duplicate_registrations_rejected(self):
        self.assertEqual(self.register(password="123").status_code, 400)
        self.assertEqual(self.register().status_code, 201)
        self.assertEqual(self.register(email="other@example.com").status_code, 400)  # same username
        self.assertEqual(self.register(username="sam2").status_code, 400)  # same email
        self.assertEqual(self.register(username="x", email="x@example.com", timezone="Mars/Base").status_code, 400)

    def test_wrong_password(self):
        self.register()
        res = self.api.post("/api/auth/login/", {"username": "sam", "password": "nope"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("detail", res.data)

    def test_private_endpoints_need_auth(self):
        for url in ["/api/habits/", "/api/dashboard/", "/api/calendar/", "/api/goals/", "/api/reminders/",
                    "/api/analytics/", "/api/skips/", "/api/streaks/", "/api/auth/me/"]:
            self.assertEqual(self.api.get(url).status_code, 401, url)

    def test_profile_update_and_password_change(self):
        user = make_user("pat")
        api = client_for(user)
        res = api.patch("/api/auth/me/", {"first_name": "Pat", "theme": "dark", "timezone": "Europe/Paris"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual((res.data["theme"], res.data["timezone"]), ("dark", "Europe/Paris"))
        self.assertEqual(api.patch("/api/auth/me/", {"timezone": "Nope/Zone"}, format="json").status_code, 400)
        bad = api.post("/api/auth/password/", {"old_password": "wrong", "new_password": "Another-pass-77"}, format="json")
        self.assertEqual(bad.status_code, 400)
        ok = api.post("/api/auth/password/", {"old_password": "Str0ng-pass-123", "new_password": "Another-pass-77"}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(self.api.post("/api/auth/login/", {"username": "pat", "password": "Another-pass-77"}, format="json").status_code, 200)


class TimezoneTests(TestCase):
    def test_today_follows_user_timezone(self):
        from datetime import datetime, timezone as dt_tz
        from unittest import mock

        from accounts.utils import user_today

        kolkata = make_user("asha", tz="Asia/Kolkata")
        la = make_user("lee", tz="America/Los_Angeles")
        instant = datetime(2026, 6, 1, 20, 0, tzinfo=dt_tz.utc)  # 01:30 Jun 2 in Kolkata, 13:00 Jun 1 in LA
        with mock.patch("accounts.utils.timezone.now", return_value=instant):
            self.assertEqual(str(user_today(kolkata)), "2026-06-02")
            self.assertEqual(str(user_today(la)), "2026-06-01")
