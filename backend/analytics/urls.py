from django.urls import path

from . import views

urlpatterns = [
    path("dashboard/", views.DashboardView.as_view()),
    path("calendar/", views.CalendarView.as_view()),
    path("streaks/", views.StreaksView.as_view()),
    path("analytics/", views.AnalyticsView.as_view()),
]
