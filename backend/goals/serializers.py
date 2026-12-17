from rest_framework import serializers

from habits.models import Habit

from .models import WeeklyGoal
from .services import goal_progress


class WeeklyGoalSerializer(serializers.ModelSerializer):
    habit_name = serializers.CharField(source="habit.name", read_only=True, default=None)
    progress = serializers.SerializerMethodField()

    class Meta:
        model = WeeklyGoal
        fields = [
            "id", "title", "habit", "habit_name", "category", "target_count", "is_active", "created_at", "progress",
        ]
        read_only_fields = ["id", "created_at"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None:
            self.fields["habit"].queryset = Habit.objects.filter(user=request.user, deleted_on__isnull=True)

    def get_progress(self, goal):
        history = self.context.get("history")
        if history is None:
            return None
        return goal_progress(goal, history, self.context["week_day"])

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Give your goal a title.")
        return value

    def validate(self, attrs):
        inst = self.instance
        habit = attrs.get("habit", inst.habit if inst else None)
        category = attrs.get("category", inst.category if inst else "")
        if habit is not None and category:
            raise serializers.ValidationError("Link a goal to a habit or a category, not both.")
        return attrs
