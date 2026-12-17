from django.contrib import admin

from .models import Habit, HabitLog, SkipDay

admin.site.register(Habit)
admin.site.register(HabitLog)
admin.site.register(SkipDay)
