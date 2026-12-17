from rest_framework.routers import SimpleRouter

from .views import HabitViewSet, SkipDayViewSet

router = SimpleRouter()
router.register("habits", HabitViewSet, basename="habit")
router.register("skips", SkipDayViewSet, basename="skip")
urlpatterns = router.urls
