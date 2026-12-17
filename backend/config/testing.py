"""Shared helpers for tests."""
from django.contrib.auth import get_user_model
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from habits.models import Habit, HabitLog

User = get_user_model()


def make_user(username="alice", password="Str0ng-pass-123", tz="UTC"):
    user = User.objects.create_user(username=username, email=f"{username}@example.com", password=password)
    user.profile.timezone = tz
    user.profile.save()
    return user


def client_for(user):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
    return client


def make_habit(user, name="Read", start_date=None, weekdays=None, **kwargs):
    from datetime import date
    weekdays = list(range(7)) if weekdays is None else weekdays
    return Habit.objects.create(
        user=user, name=name, start_date=start_date or date(2020, 1, 1), weekdays=weekdays,
        frequency="daily" if len(weekdays) == 7 else "weekdays", weekly_target=len(weekdays), **kwargs,
    )


def log(habit, *days):
    for day in days:
        HabitLog.objects.get_or_create(habit=habit, date=day)
