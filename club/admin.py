from django.contrib import admin
from .models import Player, Event, DirectMessage, Availability, GroupChat, GroupMessage, SavedLineup, Announcement, LineupTemplate

admin.site.register(Player)
admin.site.register(Event)
admin.site.register(DirectMessage)
admin.site.register(Availability)
admin.site.register(GroupChat)
admin.site.register(GroupMessage)
admin.site.register(SavedLineup)
admin.site.register(Announcement)
admin.site.register(LineupTemplate)
