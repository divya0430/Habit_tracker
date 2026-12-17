from django.conf import settings
from django.db import models


class Profile(models.Model):
    """Per-user preferences. ``timezone`` decides what "today" means for the user."""

    THEME_CHOICES = [("light", "Light"), ("dark", "Dark"), ("system", "System")]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    timezone = models.CharField(max_length=64, default="UTC")
    theme = models.CharField(max_length=10, choices=THEME_CHOICES, default="light")

    def __str__(self):
        return f"Profile<{self.user_id}>"
