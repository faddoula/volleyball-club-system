from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import (
    PlayerViewSet, EventViewSet, AvailabilityViewSet,
    csrf_token_view, register_view, login_view, logout_view, me_view,
    users_list, conversations_list, thread_view, send_message_view,
    accounts_by_role,
    group_chats_view, group_chat_detail, group_messages_view, group_send_message,
    lineup_for_event, announcements_view, delete_announcement,
    lineup_templates_view, delete_lineup_template,
)

router = DefaultRouter()
router.register(r'players', PlayerViewSet)
router.register(r'events', EventViewSet)
router.register(r'availability', AvailabilityViewSet)

urlpatterns = router.urls + [
    path('auth/csrf/',             csrf_token_view),
    path('auth/register/',         register_view),
    path('auth/login/',            login_view),
    path('auth/logout/',           logout_view),
    path('auth/me/',               me_view),
    path('users/',                 users_list),
    path('messages/',              conversations_list),
    path('messages/thread/<int:user_id>/', thread_view),
    path('messages/send/',         send_message_view),
    path('accounts/<str:role>/',                    accounts_by_role),
    path('groups/',                                 group_chats_view),
    path('groups/<int:group_id>/',                  group_chat_detail),
    path('groups/<int:group_id>/messages/',          group_messages_view),
    path('groups/<int:group_id>/messages/send/',     group_send_message),
    path('lineups/<int:event_id>/',                  lineup_for_event),
    path('announcements/',                           announcements_view),
    path('announcements/<int:ann_id>/',              delete_announcement),
    path('lineup-templates/',                        lineup_templates_view),
    path('lineup-templates/<int:tmpl_id>/',          delete_lineup_template),
]
