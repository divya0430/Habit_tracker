from rest_framework.routers import SimpleRouter

from .views import WeeklyGoalViewSet

router = SimpleRouter()
router.register("goals", WeeklyGoalViewSet, basename="goal")
urlpatterns = router.urls
