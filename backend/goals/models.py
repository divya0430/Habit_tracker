from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q

from habits.models import Category


class WeeklyGoal(models.Model):
    """"Do X on N days per week". Linked to one habit, a whole category, or (neither) any habit.

    Progress is the number of distinct days in the week with a qualifying completion.
    """

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="weekly_goals")
    title = models.CharField(max_length=100)
    habit = models.ForeignKey("habits.Habit", null=True, blank=True, on_delete=models.CASCADE, related_name="goals")
    category = models.CharField(max_length=20, choices=Category.choices, blank=True)
    target_count = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(7)])
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["user", "is_active"])]
        constraints = [
            models.CheckConstraint(
                condition=Q(target_count__gte=1) & Q(target_count__lte=7), name="goal_target_1_7"
            ),
            models.CheckConstraint(
                condition=Q(habit__isnull=True) | Q(category=""), name="goal_habit_xor_category"
            ),
        ]

    def __str__(self):
        return self.title
