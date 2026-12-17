from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.utils import user_now
from habits.services import HabitHistory

from .models import Reminder
from .serializers import ReminderSerializer


class ReminderViewSet(viewsets.ModelViewSet):
    serializer_class = ReminderSerializer

    def get_queryset(self):
        return Reminder.objects.filter(
            habit__user=self.request.user, habit__deleted_on__isnull=True
        ).select_related("habit")

    @action(detail=False, methods=["get"])
    def pending(self, request):
        """Enabled reminders for habits that are still open today, plus the user's local clock.

        The web app polls this while it is open and shows a browser notification when ``due`` is true.
        There is no server-side push: nothing is delivered while the app is closed.
        """
        now = user_now(request.user)
        history = HabitHistory(request.user, now.date())
        items = []
        for reminder in self.get_queryset().filter(enabled=True):
            habit = reminder.habit
            if not habit.is_scheduled_on(history.today):
                continue
            if history.is_done(habit, history.today) or history.is_skipped(habit, history.today):
                continue
            data = ReminderSerializer(reminder, context={"request": request}).data
            data["due"] = reminder.time <= now.time()
            items.append(data)
        return Response({"date": history.today, "now": now.strftime("%H:%M"), "results": items})
