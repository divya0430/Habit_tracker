from datetime import timedelta

from rest_framework import serializers

from accounts.utils import user_today
from reminders.models import Reminder

from .models import Habit, SkipDay
from .services import HabitHistory

_UNSET = object()


class HabitSerializer(serializers.ModelSerializer):
    weekdays = serializers.ListField(
        child=serializers.IntegerField(min_value=0, max_value=6), required=False, allow_empty=True
    )
    weekly_target = serializers.IntegerField(required=False, min_value=1, max_value=7)
    start_date = serializers.DateField(required=False)
    reminder_time = serializers.TimeField(required=False, allow_null=True)
    reminder_enabled = serializers.SerializerMethodField()
    scheduled_today = serializers.SerializerMethodField()
    completed_today = serializers.SerializerMethodField()
    skipped_today = serializers.SerializerMethodField()
    current_streak = serializers.SerializerMethodField()
    longest_streak = serializers.SerializerMethodField()
    completed_total = serializers.SerializerMethodField()
    week_completed = serializers.SerializerMethodField()

    class Meta:
        model = Habit
        fields = [
            "id", "name", "description", "category", "frequency", "weekdays", "weekly_target", "start_date",
            "reminder_time", "reminder_enabled", "created_at",
            "scheduled_today", "completed_today", "skipped_today",
            "current_streak", "longest_streak", "completed_total", "week_completed",
        ]
        read_only_fields = ["id", "created_at"]

    # -- computed fields (all derived from the history helper) ------------------------
    def _history(self):
        history = self.context.get("history")
        if history is None:
            user = self.context["request"].user
            history = HabitHistory(user, user_today(user))
            self.context["history"] = history
        return history

    def get_reminder_enabled(self, habit):
        reminder = getattr(habit, "reminder", None)
        return reminder.enabled if reminder else False

    def get_scheduled_today(self, habit):
        return habit.is_scheduled_on(self._history().today)

    def get_completed_today(self, habit):
        h = self._history()
        return h.is_done(habit, h.today)

    def get_skipped_today(self, habit):
        h = self._history()
        return habit.is_scheduled_on(h.today) and h.is_skipped(habit, h.today)

    def get_current_streak(self, habit):
        return self._history().habit_streaks(habit)["current"]

    def get_longest_streak(self, habit):
        return self._history().habit_streaks(habit)["longest"]

    def get_completed_total(self, habit):
        return len(self._history().logs_by_habit.get(habit.id, ()))

    def get_week_completed(self, habit):
        h = self._history()
        return h.week_done_count(habit, h.today)

    # -- validation -----------------------------------------------------------------
    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Give your habit a name.")
        user = self.context["request"].user
        clash = Habit.objects.filter(user=user, deleted_on__isnull=True, name__iexact=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("You already have a habit with this name.")
        return value

    def validate(self, attrs):
        inst = self.instance
        frequency = attrs.get("frequency", inst.frequency if inst else "daily")
        if frequency == "daily":
            weekdays = list(range(7))
        else:
            weekdays = sorted(set(attrs.get("weekdays", inst.weekdays if inst else [])))
            if not weekdays:
                raise serializers.ValidationError({"weekdays": "Choose at least one weekday."})
        attrs["weekdays"] = weekdays

        if "weekly_target" in attrs:
            target = attrs["weekly_target"]
        elif inst:
            target = min(inst.weekly_target, len(weekdays))
        else:
            target = len(weekdays)
        if not 1 <= target <= len(weekdays):
            raise serializers.ValidationError(
                {"weekly_target": f"Target must be between 1 and {len(weekdays)} for this schedule."}
            )
        attrs["weekly_target"] = target

        if inst is None and "start_date" not in attrs:
            attrs["start_date"] = user_today(self.context["request"].user)
        return attrs

    # -- writes ---------------------------------------------------------------------
    def _sync_reminder(self, habit, time):
        if time is _UNSET:
            return
        if time is None:
            Reminder.objects.filter(habit=habit).delete()
        else:
            Reminder.objects.update_or_create(habit=habit, defaults={"time": time})
        habit.refresh_from_db()

    def create(self, validated_data):
        time = validated_data.pop("reminder_time", _UNSET)
        habit = super().create(validated_data)
        self._sync_reminder(habit, time)
        return habit

    def update(self, instance, validated_data):
        time = validated_data.pop("reminder_time", _UNSET)
        habit = super().update(instance, validated_data)
        self._sync_reminder(habit, time)
        return habit


class SkipDaySerializer(serializers.ModelSerializer):
    habit_name = serializers.CharField(source="habit.name", read_only=True, default=None)

    class Meta:
        model = SkipDay
        fields = ["id", "habit", "habit_name", "date", "reason", "created_at"]
        read_only_fields = ["id", "created_at"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None:  # a user can only reference their own, non-deleted habits
            self.fields["habit"].queryset = Habit.objects.filter(user=request.user, deleted_on__isnull=True)

    def validate(self, attrs):
        user = self.context["request"].user
        habit, day = attrs.get("habit"), attrs["date"]
        existing = SkipDay.objects.filter(user=user, date=day, habit=habit)
        if existing.exists():
            who = "this habit" if habit else "all habits"
            raise serializers.ValidationError(f"A rest day for {who} is already planned on {day}.")
        if habit is not None:
            if habit.logs.filter(date=day).exists():
                raise serializers.ValidationError("This habit is already completed on that date; undo it first.")
            if not habit.is_scheduled_on(day):
                raise serializers.ValidationError("This habit is not scheduled on that date, so there is nothing to skip.")
        return attrs
