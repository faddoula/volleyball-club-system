from django.db import models
from django.contrib.auth.models import User
from django.db.models.signals import post_save
from django.dispatch import receiver


class UserProfile(models.Model):
    ROLE_CHOICES = [
        ('coach',   'Coach'),
        ('manager', 'Manager'),
        ('player',  'Player'),
    ]
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default='player')

    def __str__(self):
        return f"{self.user.username} ({self.role})"


@receiver(post_save, sender=User)
def create_profile(sender, instance, created, **kwargs):
    if created:
        UserProfile.objects.get_or_create(user=instance)


class Player(models.Model):
    POSITION_CHOICES = [
        ('Setter', 'Setter'),
        ('Libero', 'Libero'),
        ('Middle Blocker', 'Middle Blocker'),
        ('Outside Hitter', 'Outside Hitter'),
        ('Opposite', 'Opposite'),
        ('Defensive Specialist', 'Defensive Specialist'),
    ]
    SKILL_LEVEL_CHOICES = [
        ('Beginner', 'Beginner'),
        ('Intermediate', 'Intermediate'),
        ('Advanced', 'Advanced'),
        ('Elite', 'Elite'),
    ]

    name            = models.CharField(max_length=100)
    age             = models.PositiveIntegerField()
    position        = models.CharField(max_length=30, choices=POSITION_CHOICES)
    skill_level     = models.CharField(max_length=20, choices=SKILL_LEVEL_CHOICES)
    email           = models.EmailField(blank=True, default='')
    phone           = models.CharField(max_length=20, blank=True, default='')
    emergency_name  = models.CharField(max_length=100, blank=True, default='')
    emergency_phone = models.CharField(max_length=20, blank=True, default='')

    attendance      = models.FloatField(default=0.85)
    performance     = models.IntegerField(default=75)

    skill_serving   = models.IntegerField(default=70)
    skill_passing   = models.IntegerField(default=70)
    skill_setting   = models.IntegerField(default=70)
    skill_blocking  = models.IntegerField(default=70)
    skill_attacking = models.IntegerField(default=70)

    created_at      = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return f"{self.name} ({self.position})"


class Event(models.Model):
    EVENT_TYPE_CHOICES = [
        ('Match', 'Match'),
        ('Training', 'Training'),
        ('Tournament', 'Tournament'),
        ('Meeting', 'Meeting'),
    ]

    name     = models.CharField(max_length=200)
    type     = models.CharField(max_length=20, choices=EVENT_TYPE_CHOICES)
    date     = models.DateField()
    time     = models.TimeField()
    location = models.CharField(max_length=200, blank=True, default='')
    notes    = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['date', 'time']

    def __str__(self):
        return f"{self.name} ({self.date})"


class DirectMessage(models.Model):
    sender    = models.ForeignKey(User, on_delete=models.CASCADE, related_name='sent_messages')
    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name='received_messages')
    content   = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['timestamp']

    def __str__(self):
        return f"{self.sender.username} → {self.recipient.username}: {self.content[:50]}"


class GroupChat(models.Model):
    name       = models.CharField(max_length=100)
    created_by = models.ForeignKey(User, on_delete=models.CASCADE, related_name='created_groups')
    members    = models.ManyToManyField(User, related_name='group_chats', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class GroupMessage(models.Model):
    group     = models.ForeignKey(GroupChat, on_delete=models.CASCADE, related_name='messages')
    sender    = models.ForeignKey(User, on_delete=models.CASCADE, related_name='group_messages')
    content   = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['timestamp']

    def __str__(self):
        return f"[{self.group.name}] {self.sender.username}: {self.content[:50]}"


class SavedLineup(models.Model):
    event      = models.OneToOneField(Event, on_delete=models.CASCADE, related_name='saved_lineup')
    lineup_json = models.JSONField()
    saved_by   = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='saved_lineups')
    saved_at   = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Lineup for {self.event.name}"


class Announcement(models.Model):
    author    = models.ForeignKey(User, on_delete=models.CASCADE, related_name='announcements')
    content   = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.author.username}: {self.content[:60]}"


class LineupTemplate(models.Model):
    name        = models.CharField(max_length=100)
    lineup_json = models.JSONField()
    created_by  = models.ForeignKey(User, on_delete=models.CASCADE, related_name='lineup_templates')
    created_at  = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Availability(models.Model):
    player    = models.ForeignKey(Player, on_delete=models.CASCADE, related_name='availability_set')
    event     = models.ForeignKey(Event, on_delete=models.CASCADE, related_name='availability_set')
    available = models.BooleanField(default=True)

    class Meta:
        unique_together = [('player', 'event')]

    def __str__(self):
        return f"{self.player.name} @ {self.event.name}: {'Available' if self.available else 'Unavailable'}"
