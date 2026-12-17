from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.utils import parse_date, user_today
from goals.models import WeeklyGoal
from reminders.models import Reminder

from .models import Habit, HabitLog, SkipDay
from .serializers import HabitSerializer, SkipDaySerializer
from .services import HabitHistory


class HabitViewSet(viewsets.ModelViewSet):
    """CRUD for the signed-in user's habits only. DELETE is a soft delete that keeps history."""

    serializer_class = HabitSerializer

    def get_queryset(self):
        qs = Habit.objects.filter(user=self.request.user, deleted_on__isnull=True).select_related("reminder")
        category = self.request.query_params.get("category")
        return qs.filter(category=category) if category else qs

    def get_serializer_context(self):
        context = super().get_serializer_context()
        user = self.request.user
        if user.is_authenticated:
            context["history"] = HabitHistory(user, user_today(user))
        return context

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def perform_destroy(self, habit):
        habit.deleted_on = user_today(self.request.user)
        habit.save(update_fields=["deleted_on", "updated_at"])
        Reminder.objects.filter(habit=habit).delete()
        WeeklyGoal.objects.filter(habit=habit).update(is_active=False)

    @action(detail=True, methods=["post", "delete"], url_path="complete")
    def complete(self, request, pk=None):
        """POST marks the habit done on ``date`` (default today); DELETE undoes it."""
        habit = self.get_object()
        today = user_today(request.user)
        raw = request.data.get("date") or request.query_params.get("date")
        day = parse_date(raw, "date") if raw else today
        if day > today:
            return Response({"detail": "You can't complete a habit in the future."}, status=400)
        if day < habit.start_date:
            return Response({"detail": "That date is before the habit's start date."}, status=400)

        if request.method == "POST":
            _, created = HabitLog.objects.get_or_create(habit=habit, date=day)
            SkipDay.objects.filter(habit=habit, date=day).delete()  # completing overrides a planned skip
            code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
        else:
            HabitLog.objects.filter(habit=habit, date=day).delete()
            code = status.HTTP_200_OK
        serializer = HabitSerializer(
            habit, context={"request": request, "history": HabitHistory(request.user, today)}
        )
        return Response({"date": day, "habit": serializer.data}, status=code)


class SkipDayViewSet(
    mixins.CreateModelMixin, mixins.ListModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet
):
    serializer_class = SkipDaySerializer

    def get_queryset(self):
        qs = SkipDay.objects.filter(user=self.request.user).select_related("habit")
        params = self.request.query_params
        if params.get("from"):
            qs = qs.filter(date__gte=parse_date(params["from"], "from"))
        if params.get("to"):
            qs = qs.filter(date__lte=parse_date(params["to"], "to"))
        if params.get("habit"):
            qs = qs.filter(habit_id=params["habit"])
        if params.get("scope") == "global":
            qs = qs.filter(habit__isnull=True)
        elif params.get("scope") == "habit":
            qs = qs.filter(habit__isnull=False)
        return qs

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)
