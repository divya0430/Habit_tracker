from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.utils import parse_date, user_today
from habits.services import HabitHistory

from .models import WeeklyGoal
from .serializers import WeeklyGoalSerializer
from .services import performance


class WeeklyGoalViewSet(viewsets.ModelViewSet):
    serializer_class = WeeklyGoalSerializer

    def get_queryset(self):
        qs = WeeklyGoal.objects.filter(user=self.request.user).select_related("habit")
        if self.request.query_params.get("active") == "true":
            qs = qs.filter(is_active=True)
        return qs

    def get_serializer_context(self):
        context = super().get_serializer_context()
        user = self.request.user
        if user.is_authenticated:
            today = user_today(user)
            context["history"] = HabitHistory(user, today)
            week = self.request.query_params.get("week")
            context["week_day"] = parse_date(week, "week") if week else today
        return context

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=False, methods=["get"])
    def performance(self, request):
        user = request.user
        history = HabitHistory(user, user_today(user))
        goals = list(WeeklyGoal.objects.filter(user=user, is_active=True))
        return Response(performance(goals, history))
