from rest_framework import serializers
from django.contrib.auth.models import User
from .models import Player, Event, DirectMessage, Availability, UserProfile, SavedLineup, Announcement, LineupTemplate


class RegisterSerializer(serializers.Serializer):
    username  = serializers.CharField(max_length=150)
    password  = serializers.CharField(write_only=True, min_length=8)
    role      = serializers.ChoiceField(choices=['coach', 'manager', 'player'])

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("Username already taken.")
        return value

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            password=validated_data['password'],
        )
        # Use update_or_create so the role is set correctly even if the
        # post_save signal already created the profile with the default role.
        UserProfile.objects.update_or_create(
            user=user,
            defaults={'role': validated_data['role']},
        )
        return user


class PlayerSerializer(serializers.ModelSerializer):
    # Re-nest skill columns into the skills dict the JS expects: player.skills.serving
    skills = serializers.SerializerMethodField()
    # camelCase fields to match existing JS field names exactly
    skillLevel      = serializers.CharField(source='skill_level')
    emergencyName   = serializers.CharField(source='emergency_name', allow_blank=True)
    emergencyPhone  = serializers.CharField(source='emergency_phone', allow_blank=True)

    class Meta:
        model = Player
        fields = [
            'id', 'name', 'age', 'position', 'skillLevel',
            'email', 'phone', 'emergencyName', 'emergencyPhone',
            'attendance', 'performance', 'skills',
        ]

    def get_skills(self, obj):
        return {
            'serving':   obj.skill_serving,
            'passing':   obj.skill_passing,
            'setting':   obj.skill_setting,
            'blocking':  obj.skill_blocking,
            'attacking': obj.skill_attacking,
        }

    def create(self, validated_data):
        # Map camelCase incoming keys to model snake_case fields
        return Player.objects.create(**validated_data)


class PlayerWriteSerializer(serializers.ModelSerializer):
    """Used for POST/PATCH — accepts camelCase from the JS form plus raw stat fields."""
    skillLevel      = serializers.CharField(source='skill_level', required=False)
    emergencyName   = serializers.CharField(source='emergency_name', required=False, allow_blank=True)
    emergencyPhone  = serializers.CharField(source='emergency_phone', required=False, allow_blank=True)

    class Meta:
        model = Player
        fields = [
            'name', 'age', 'position', 'skillLevel',
            'email', 'phone', 'emergencyName', 'emergencyPhone',
            'performance', 'attendance',
            'skill_serving', 'skill_passing', 'skill_setting',
            'skill_blocking', 'skill_attacking',
        ]
        extra_kwargs = {f: {'required': False} for f in [
            'name', 'age', 'position',
            'performance', 'attendance',
            'skill_serving', 'skill_passing', 'skill_setting',
            'skill_blocking', 'skill_attacking',
        ]}


class EventSerializer(serializers.ModelSerializer):
    class Meta:
        model = Event
        fields = ['id', 'name', 'type', 'date', 'time', 'location', 'notes']


class DirectMessageSerializer(serializers.ModelSerializer):
    sender_id       = serializers.IntegerField(source='sender.id',       read_only=True)
    sender_username = serializers.CharField(source='sender.username',    read_only=True)
    recipient_id    = serializers.IntegerField(source='recipient.id',    read_only=True)

    class Meta:
        model  = DirectMessage
        fields = ['id', 'sender_id', 'sender_username', 'recipient_id', 'content', 'timestamp']


class AvailabilitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Availability
        fields = ['id', 'player', 'event', 'available']


class SavedLineupSerializer(serializers.ModelSerializer):
    class Meta:
        model = SavedLineup
        fields = ['id', 'event', 'lineup_json', 'saved_by', 'saved_at']
        read_only_fields = ['saved_by', 'saved_at']


class AnnouncementSerializer(serializers.ModelSerializer):
    author_username = serializers.CharField(source='author.username', read_only=True)

    class Meta:
        model = Announcement
        fields = ['id', 'author_username', 'content', 'created_at']


class LineupTemplateSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source='created_by.username', read_only=True)

    class Meta:
        model = LineupTemplate
        fields = ['id', 'name', 'lineup_json', 'created_by_username', 'created_at']
