from zoneinfo import ZoneInfo

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import Profile

User = get_user_model()


def _validate_timezone(value):
    try:
        ZoneInfo(value)
    except Exception:
        raise serializers.ValidationError("Unknown timezone. Use an IANA name such as Asia/Kolkata.")
    return value


class UserSerializer(serializers.ModelSerializer):
    timezone = serializers.CharField(source="profile.timezone", required=False)
    theme = serializers.ChoiceField(source="profile.theme", choices=Profile.THEME_CHOICES, required=False)

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "timezone", "theme", "date_joined"]
        read_only_fields = ["id", "username", "date_joined"]

    def validate_timezone(self, value):
        return _validate_timezone(value)

    def validate_email(self, value):
        value = value.strip().lower()
        qs = User.objects.filter(email__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def update(self, instance, validated_data):
        profile_data = validated_data.pop("profile", {})
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        profile, _ = Profile.objects.get_or_create(user=instance)
        for attr, value in profile_data.items():
            setattr(profile, attr, value)
        profile.save()
        return instance


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    timezone = serializers.CharField(required=False, default="UTC")

    def validate_username(self, value):
        value = value.strip()
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_timezone(self, value):
        return _validate_timezone(value)

    def validate(self, attrs):
        probe = User(username=attrs["username"], email=attrs["email"], first_name=attrs.get("first_name", ""))
        try:
            validate_password(attrs["password"], user=probe)
        except Exception as exc:
            raise serializers.ValidationError({"password": list(getattr(exc, "messages", [str(exc)]))})
        return attrs

    def create(self, validated_data):
        tz = validated_data.pop("timezone")
        user = User.objects.create_user(**validated_data)
        user.profile.timezone = tz  # profile row is created by a post_save signal
        user.profile.save(update_fields=["timezone"])
        return user


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(help_text="Username or email")
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate(self, attrs):
        identifier = attrs["username"].strip()
        if "@" in identifier:
            match = User.objects.filter(email__iexact=identifier).first()
            identifier = match.username if match else identifier
        user = authenticate(username=identifier, password=attrs["password"])
        if not user or not user.is_active:
            raise serializers.ValidationError("Incorrect username or password.")
        attrs["user"] = user
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_old_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value):
        validate_password(value, user=self.context["request"].user)
        return value
