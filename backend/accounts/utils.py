"""Timezone-aware date helpers. "Today" is always the user's local calendar date."""
from datetime import date
from zoneinfo import ZoneInfo

from django.utils import timezone
from rest_framework.exceptions import ValidationError


def user_tz(user):
    profile = getattr(user, "profile", None)
    try:
        return ZoneInfo(profile.timezone if profile else "UTC")
    except Exception:
        return ZoneInfo("UTC")


def user_now(user):
    return timezone.now().astimezone(user_tz(user))


def user_today(user):
    return user_now(user).date()


def parse_date(value, name="date"):
    try:
        return date.fromisoformat(str(value))
    except (TypeError, ValueError):
        raise ValidationError({name: "Use the format YYYY-MM-DD."})
