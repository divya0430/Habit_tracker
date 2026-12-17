from django.db import models


class Reminder(models.Model):
    """One optional daily reminder per habit, at a local clock time in the user's timezone."""

    habit = models.OneToOneField("habits.Habit", on_delete=models.CASCADE, related_name="reminder")
    time = models.TimeField()
    enabled = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["time", "id"]

    def __str__(self):
        return f"{self.habit_id} @ {self.time}"
