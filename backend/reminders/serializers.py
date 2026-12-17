from rest_framework import serializers

from habits.models import Habit

from .models import Reminder


class ReminderSerializer(serializers.ModelSerializer):
    habit_name = serializers.CharField(source="habit.name", read_only=True)
    habit_category = serializers.CharField(source="habit.category", read_only=True)

    class Meta:
        model = Reminder
        fields = ["id", "habit", "habit_name", "habit_category", "time", "enabled"]
        read_only_fields = ["id"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None:
            self.fields["habit"].queryset = Habit.objects.filter(user=request.user, deleted_on__isnull=True)
        if self.instance is not None:  # the habit of an existing reminder can't be swapped
            self.fields["habit"].read_only = True

    def validate_habit(self, habit):
        if Reminder.objects.filter(habit=habit).exists():
            raise serializers.ValidationError("This habit already has a reminder. Edit it instead.")
        return habit
