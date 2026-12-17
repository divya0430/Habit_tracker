from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q


class Category(models.TextChoices):
    STUDY = "study", "Study"
    FITNESS = "fitness", "Fitness"
    HEALTH = "health", "Health"
    READING = "reading", "Reading"
    PERSONAL = "personal", "Personal"
    HOBBIES = "hobbies", "Hobbies"
    OTHER = "other", "Other"


class Frequency(models.TextChoices):
    DAILY = "daily", "Every day"
    WEEKDAYS = "weekdays", "Selected weekdays"


class Habit(models.Model):
    """A habit a user wants to repeat.

    ``weekdays`` always holds the scheduled weekdays (0=Mon … 6=Sun); "daily" habits store all seven,
    so schedule checks are one lookup. Deleting a habit is a *soft* delete (``deleted_on``): the habit
    disappears from the app but its completion history still counts toward calendars and streaks.
    """

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="habits")
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, max_length=500)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.OTHER)
    frequency = models.CharField(max_length=10, choices=Frequency.choices, default=Frequency.DAILY)
    weekdays = models.JSONField(default=list)
    weekly_target = models.PositiveSmallIntegerField(
        default=7, validators=[MinValueValidator(1), MaxValueValidator(7)]
    )
    start_date = models.DateField()
    deleted_on = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["user", "deleted_on"])]
        constraints = [
            models.CheckConstraint(
                condition=Q(weekly_target__gte=1) & Q(weekly_target__lte=7), name="habit_weekly_target_1_7"
            ),
            models.UniqueConstraint(
                fields=["user", "name"], condition=Q(deleted_on__isnull=True), name="unique_active_habit_name"
            ),
        ]

    def __str__(self):
        return self.name

    def is_scheduled_on(self, day):
        if day < self.start_date:
            return False
        if self.deleted_on is not None and day >= self.deleted_on:
            return False
        return day.weekday() in self.weekdays

    @property
    def reminder_time(self):
        reminder = getattr(self, "reminder", None)  # reverse one-to-one; None if absent
        return reminder.time if reminder else None


class HabitLog(models.Model):
    """One completion of a habit on a calendar date (the user's local date)."""

    habit = models.ForeignKey(Habit, on_delete=models.CASCADE, related_name="logs")
    date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
        indexes = [models.Index(fields=["date"])]
        constraints = [models.UniqueConstraint(fields=["habit", "date"], name="unique_habit_log_per_day")]

    def __str__(self):
        return f"{self.habit_id}@{self.date}"


class SkipDay(models.Model):
    """A planned rest day. ``habit`` empty means a rest day for *all* habits."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="skip_days")
    habit = models.ForeignKey(Habit, null=True, blank=True, on_delete=models.CASCADE, related_name="skips")
    date = models.DateField()
    reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
        indexes = [models.Index(fields=["user", "date"])]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "date"], condition=Q(habit__isnull=True), name="unique_global_rest_day"
            ),
            models.UniqueConstraint(
                fields=["habit", "date"], condition=Q(habit__isnull=False), name="unique_habit_skip_day"
            ),
        ]

    def __str__(self):
        return f"skip {self.date} ({'all' if self.habit_id is None else self.habit_id})"
