from rest_framework import viewsets, status
from rest_framework.decorators import action, api_view
from rest_framework.response import Response

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.middleware.csrf import get_token
from django.http import JsonResponse
from django.views.decorators.http import require_POST

from .models import Player, Event, DirectMessage, Availability, UserProfile, GroupChat, GroupMessage, SavedLineup, Announcement, LineupTemplate
from .serializers import (
    PlayerSerializer, PlayerWriteSerializer,
    EventSerializer, DirectMessageSerializer, AvailabilitySerializer,
    RegisterSerializer, SavedLineupSerializer, AnnouncementSerializer, LineupTemplateSerializer,
)


def _user_data(user):
    """Return a dict with the logged-in user's public info."""
    role = 'player'
    try:
        # Refresh from DB to avoid returning a stale cached profile role
        profile = UserProfile.objects.get(user=user)
        role = profile.role
    except UserProfile.DoesNotExist:
        pass
    return {'id': user.id, 'username': user.username, 'role': role}


@api_view(['GET'])
def csrf_token_view(request):
    """Expose the CSRF token so the JS can grab it before any mutating call."""
    return JsonResponse({'csrfToken': get_token(request)})


@api_view(['POST'])
def register_view(request):
    serializer = RegisterSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    user = serializer.save()
    login(request, user)
    return Response(_user_data(user), status=status.HTTP_201_CREATED)


@api_view(['POST'])
def login_view(request):
    username = request.data.get('username', '')
    password = request.data.get('password', '')
    user = authenticate(request, username=username, password=password)
    if user is None:
        return Response({'error': 'Invalid username or password.'}, status=status.HTTP_401_UNAUTHORIZED)
    login(request, user)
    return Response(_user_data(user))


@api_view(['POST'])
def logout_view(request):
    logout(request)
    return Response({'detail': 'Logged out.'})


@api_view(['GET'])
def me_view(request):
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    return Response(_user_data(request.user))


@api_view(['GET'])
def accounts_by_role(request, role):
    """Return all accounts that have the given role (coach/manager/player)."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    profiles = UserProfile.objects.filter(role=role).select_related('user').order_by('user__username')
    data = [{'id': p.user.id, 'username': p.user.username, 'role': p.role} for p in profiles]
    return Response(data)


class PlayerViewSet(viewsets.ModelViewSet):
    queryset = Player.objects.all()

    def get_serializer_class(self):
        if self.action in ('create', 'update', 'partial_update'):
            return PlayerWriteSerializer
        return PlayerSerializer

    def create(self, request, *args, **kwargs):
        write_serializer = PlayerWriteSerializer(data=request.data)
        write_serializer.is_valid(raise_exception=True)
        player = write_serializer.save()
        # Initialize availability for all existing events
        for event in Event.objects.all():
            Availability.objects.get_or_create(player=player, event=event, defaults={'available': True})
        # Return full read shape so JS gets the nested skills dict
        read_serializer = PlayerSerializer(player)
        return Response(read_serializer.data, status=status.HTTP_201_CREATED)


class EventViewSet(viewsets.ModelViewSet):
    queryset = Event.objects.all()
    serializer_class = EventSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = serializer.save()
        # Initialize availability for all existing players
        for player in Player.objects.all():
            Availability.objects.get_or_create(player=player, event=event, defaults={'available': True})
        return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(['GET'])
def users_list(request):
    """Return all registered users except the current user."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    users = User.objects.exclude(id=request.user.id).order_by('username')
    data = []
    for u in users:
        role = 'player'
        try:
            role = u.profile.role
        except UserProfile.DoesNotExist:
            pass
        data.append({'id': u.id, 'username': u.username, 'role': role})
    return Response(data)


@api_view(['GET'])
def conversations_list(request):
    """Return one entry per unique conversation partner, with last message preview."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    from django.db.models import Q, Max
    me = request.user
    partner_ids = DirectMessage.objects.filter(
        Q(sender=me) | Q(recipient=me)
    ).values_list('sender_id', 'recipient_id')
    seen = set()
    for s, r in partner_ids:
        pid = r if s == me.id else s
        seen.add(pid)
    data = []
    for pid in seen:
        try:
            partner = User.objects.get(id=pid)
        except User.DoesNotExist:
            continue
        last = DirectMessage.objects.filter(
            Q(sender=me, recipient=partner) | Q(sender=partner, recipient=me)
        ).last()
        role = 'player'
        try:
            role = partner.profile.role
        except UserProfile.DoesNotExist:
            pass
        data.append({
            'user_id':       partner.id,
            'username':      partner.username,
            'role':          role,
            'last_message':  last.content if last else '',
            'last_timestamp': last.timestamp.isoformat() if last else '',
        })
    data.sort(key=lambda x: x['last_timestamp'], reverse=True)
    return Response(data)


@api_view(['GET'])
def thread_view(request, user_id):
    """Return all messages between the current user and user_id."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    from django.db.models import Q
    try:
        partner = User.objects.get(id=user_id)
    except User.DoesNotExist:
        return Response({'error': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)
    msgs = DirectMessage.objects.filter(
        Q(sender=request.user, recipient=partner) |
        Q(sender=partner, recipient=request.user)
    )
    return Response(DirectMessageSerializer(msgs, many=True).data)


@api_view(['POST'])
def send_message_view(request):
    """Send a direct message to another user."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    recipient_id = request.data.get('recipient_id')
    content      = request.data.get('content', '').strip()
    if not recipient_id or not content:
        return Response({'error': 'recipient_id and content are required.'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        recipient = User.objects.get(id=recipient_id)
    except User.DoesNotExist:
        return Response({'error': 'Recipient not found.'}, status=status.HTTP_404_NOT_FOUND)
    msg = DirectMessage.objects.create(sender=request.user, recipient=recipient, content=content)
    return Response(DirectMessageSerializer(msg).data, status=status.HTTP_201_CREATED)


def _group_data(group, user):
    return {
        'id':         group.id,
        'name':       group.name,
        'created_by': group.created_by.username,
        'is_owner':   group.created_by == user,
        'member_count': group.members.count(),
        'members':    [{'id': m.id, 'username': m.username} for m in group.members.all()],
    }


def _group_msg_data(msg):
    return {
        'id':              msg.id,
        'sender_id':       msg.sender.id,
        'sender_username': msg.sender.username,
        'content':         msg.content,
        'timestamp':       msg.timestamp.isoformat(),
    }


@api_view(['GET', 'POST'])
def group_chats_view(request):
    """GET: list groups the user belongs to. POST: create a new group."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)

    if request.method == 'GET':
        groups = GroupChat.objects.filter(members=request.user).prefetch_related('members')
        return Response([_group_data(g, request.user) for g in groups])

    # POST — create group
    name       = request.data.get('name', '').strip()
    member_ids = request.data.get('member_ids', [])
    if not name:
        return Response({'error': 'Group name is required.'}, status=status.HTTP_400_BAD_REQUEST)
    group = GroupChat.objects.create(name=name, created_by=request.user)
    # Always add the creator
    members = list(User.objects.filter(id__in=member_ids))
    members.append(request.user)
    group.members.set(members)
    return Response(_group_data(group, request.user), status=status.HTTP_201_CREATED)


@api_view(['GET', 'DELETE'])
def group_chat_detail(request, group_id):
    """GET: group info. DELETE: delete group (owner only)."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    try:
        group = GroupChat.objects.prefetch_related('members').get(id=group_id)
    except GroupChat.DoesNotExist:
        return Response({'error': 'Group not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'DELETE':
        if group.created_by != request.user:
            return Response({'error': 'Only the owner can delete this group.'}, status=status.HTTP_403_FORBIDDEN)
        group.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    return Response(_group_data(group, request.user))


@api_view(['GET'])
def group_messages_view(request, group_id):
    """Return all messages in a group the user belongs to."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    try:
        group = GroupChat.objects.get(id=group_id, members=request.user)
    except GroupChat.DoesNotExist:
        return Response({'error': 'Group not found or access denied.'}, status=status.HTTP_404_NOT_FOUND)
    msgs = GroupMessage.objects.filter(group=group).select_related('sender')
    return Response([_group_msg_data(m) for m in msgs])


@api_view(['POST'])
def group_send_message(request, group_id):
    """Send a message to a group."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    try:
        group = GroupChat.objects.get(id=group_id, members=request.user)
    except GroupChat.DoesNotExist:
        return Response({'error': 'Group not found or access denied.'}, status=status.HTTP_404_NOT_FOUND)
    content = request.data.get('content', '').strip()
    if not content:
        return Response({'error': 'content is required.'}, status=status.HTTP_400_BAD_REQUEST)
    msg = GroupMessage.objects.create(group=group, sender=request.user, content=content)
    return Response(_group_msg_data(msg), status=status.HTTP_201_CREATED)


class AvailabilityViewSet(viewsets.ModelViewSet):
    queryset = Availability.objects.all()
    serializer_class = AvailabilitySerializer

    @action(detail=False, methods=['get'])
    def as_dict(self, request):
        """
        Returns {"playerId_eventId": bool} — the exact shape generateLineup() uses:
            const key = `${player.id}_${eventId}`;
            return availability[key] !== false;
        """
        result = {}
        for row in Availability.objects.all():
            key = f"{row.player_id}_{row.event_id}"
            result[key] = row.available
        return Response(result)


@api_view(['GET', 'POST'])
def lineup_for_event(request, event_id):
    """GET: return saved lineup for event. POST: save/overwrite lineup."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)

    if request.method == 'GET':
        try:
            saved = SavedLineup.objects.get(event_id=event_id)
            return Response(SavedLineupSerializer(saved).data)
        except SavedLineup.DoesNotExist:
            return Response(None)

    # POST
    lineup_json = request.data.get('lineup_json')
    if lineup_json is None:
        return Response({'error': 'lineup_json is required.'}, status=status.HTTP_400_BAD_REQUEST)
    saved, _ = SavedLineup.objects.update_or_create(
        event_id=event_id,
        defaults={'lineup_json': lineup_json, 'saved_by': request.user},
    )
    return Response(SavedLineupSerializer(saved).data, status=status.HTTP_200_OK)


@api_view(['GET', 'POST'])
def announcements_view(request):
    """GET: list all announcements. POST (coach/manager): create announcement."""
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)

    if request.method == 'GET':
        items = Announcement.objects.select_related('author').all()
        return Response(AnnouncementSerializer(items, many=True).data)

    # POST — check role
    try:
        profile = UserProfile.objects.get(user=request.user)
        if profile.role == 'player':
            return Response({'error': 'Only coaches/managers can post announcements.'}, status=status.HTTP_403_FORBIDDEN)
    except UserProfile.DoesNotExist:
        return Response({'error': 'Profile not found.'}, status=status.HTTP_403_FORBIDDEN)

    content = request.data.get('content', '').strip()
    if not content:
        return Response({'error': 'content is required.'}, status=status.HTTP_400_BAD_REQUEST)
    ann = Announcement.objects.create(author=request.user, content=content)
    return Response(AnnouncementSerializer(ann).data, status=status.HTTP_201_CREATED)


@api_view(['GET', 'POST'])
def lineup_templates_view(request):
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)

    if request.method == 'GET':
        templates = LineupTemplate.objects.filter(created_by=request.user)
        return Response(LineupTemplateSerializer(templates, many=True).data)

    name        = request.data.get('name', '').strip()
    lineup_json = request.data.get('lineup_json')
    if not name or lineup_json is None:
        return Response({'error': 'name and lineup_json required.'}, status=status.HTTP_400_BAD_REQUEST)
    tmpl = LineupTemplate.objects.create(name=name, lineup_json=lineup_json, created_by=request.user)
    return Response(LineupTemplateSerializer(tmpl).data, status=status.HTTP_201_CREATED)


@api_view(['DELETE'])
def delete_lineup_template(request, tmpl_id):
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    try:
        tmpl = LineupTemplate.objects.get(id=tmpl_id, created_by=request.user)
    except LineupTemplate.DoesNotExist:
        return Response({'error': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
    tmpl.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(['DELETE'])
def delete_announcement(request, ann_id):
    if not request.user.is_authenticated:
        return Response({'error': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)
    try:
        ann = Announcement.objects.get(id=ann_id)
    except Announcement.DoesNotExist:
        return Response({'error': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
    if ann.author != request.user:
        return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
    ann.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)
