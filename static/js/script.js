// Volleyball Club Management System - Main JavaScript

// ==================== DATA STORAGE ====================
// In-memory cache — populated from the API on page load
let players = [];
let events = [];
let messages = [];
let availability = {};
let lineupCache = {}; // keyed by eventId, stores { lineup, event, availableCount }

// ==================== AUTH STATE ====================
let currentUser = null; // { id, username, role }

// ==================== CSRF ====================
// Read CSRF token Django sets in the cookie (needed for POST/DELETE requests)
function getCookie(name) {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
    return null;
}

async function ensureCsrf() {
    // Hit the CSRF endpoint so Django sets the cookie before we need it.
    if (!getCookie('csrftoken')) {
        await fetch('/api/auth/csrf/');
    }
}

// ==================== AUTH UI HELPERS ====================
function switchAuthTab(tab) {
    document.getElementById('login-form').style.display    = tab === 'login'    ? '' : 'none';
    document.getElementById('register-form').style.display = tab === 'register' ? '' : 'none';
    document.getElementById('tab-login').classList.toggle('active',    tab === 'login');
    document.getElementById('tab-register').classList.toggle('active', tab === 'register');
}

function updatePasswordStrength() {
    const pw    = document.getElementById('reg-password').value;
    const bar   = document.getElementById('password-strength-bar');
    const fill  = document.getElementById('password-strength-fill');
    const label = document.getElementById('password-strength-label');
    if (!pw) { bar.style.display = 'none'; label.textContent = ''; return; }
    bar.style.display = '';
    let score = 0;
    if (pw.length >= 8)  score++;
    if (pw.length >= 12) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    const levels = [
        { pct: '20%', color: '#e74c3c', text: 'Very weak' },
        { pct: '40%', color: '#e67e22', text: 'Weak' },
        { pct: '60%', color: '#f1c40f', text: 'Fair' },
        { pct: '80%', color: '#2ecc71', text: 'Strong' },
        { pct: '100%',color: '#27ae60', text: 'Very strong' },
    ];
    const lvl = levels[Math.min(score, 4)];
    fill.style.width = lvl.pct;
    fill.style.background = lvl.color;
    label.textContent = lvl.text;
    label.style.color = lvl.color;
}

async function submitLogin() {
    const errEl = document.getElementById('login-error');
    errEl.style.display = 'none';
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    if (!username || !password) {
        errEl.textContent = 'Please enter your username and password.';
        errEl.style.display = 'block';
        return;
    }
    await ensureCsrf();
    const resp = await fetch('/api/auth/login/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCookie('csrftoken'),
        },
        body: JSON.stringify({ username, password }),
    });
    const data = await resp.json();
    if (!resp.ok) {
        errEl.textContent = data.error || 'Login failed.';
        errEl.style.display = 'block';
        return;
    }
    await onAuthSuccess(data);
}

async function submitRegister() {
    const errEl = document.getElementById('register-error');
    errEl.style.display = 'none';
    const username = document.getElementById('reg-username').value.trim();
    const password = document.getElementById('reg-password').value;
    const roleInput = document.querySelector('input[name="reg-role"]:checked');
    if (!username) {
        errEl.textContent = 'Please enter a username.';
        errEl.style.display = 'block';
        return;
    }
    if (!password || password.length < 8) {
        errEl.textContent = 'Password must be at least 8 characters.';
        errEl.style.display = 'block';
        return;
    }
    if (!roleInput) {
        errEl.textContent = 'Please select a role — Coach, Manager, or Player.';
        errEl.style.display = 'block';
        return;
    }
    await ensureCsrf();
    const resp = await fetch('/api/auth/register/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCookie('csrftoken'),
        },
        body: JSON.stringify({ username, password, role: roleInput.value }),
    });
    const data = await resp.json();
    if (!resp.ok) {
        const msgs = Object.values(data).flat();
        errEl.textContent = msgs.join(' ');
        errEl.style.display = 'block';
        return;
    }
    await onAuthSuccess(data);
}

async function onAuthSuccess(userData) {
    currentUser = userData;

    // Always reset to dashboard so stale page/nav state from a previous session is cleared
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('dashboard-page').classList.add('active');
    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    const dashLink = document.querySelector('[data-page="dashboard"]');
    if (dashLink) dashLink.classList.add('active');

    // Apply role restrictions fresh every login
    applyRoleRestrictions(userData.role);

    // Update nav user info
    document.getElementById('nav-username').textContent = userData.username;
    document.getElementById('nav-role-badge').textContent = capitalize(userData.role);
    document.getElementById('nav-role-badge').className = `nav-role-badge role-${userData.role}`;

    // Hide the auth overlay and reveal the app
    document.getElementById('auth-overlay').style.display = 'none';
    document.querySelectorAll('.app-shell').forEach(el => el.style.display = '');

    // Fresh data load
    await loadAllData();
    updateDashboard();
    loadAnnouncements();
    loadPlayers();
    loadEvents();
    loadAnalytics();
    updateLineupEventSelect();
    resetLineupDisplay();
    updateDevPlayerSelect();
    startNotifPolling();
}

async function logoutUser() {
    await fetch('/api/auth/logout/', {
        method: 'POST',
        headers: { 'X-CSRFToken': getCookie('csrftoken') },
    });
    resetSessionState();
    // Hide app, show auth overlay again
    document.querySelectorAll('.app-shell').forEach(el => el.style.display = 'none');
    document.getElementById('auth-overlay').style.display = 'flex';
    // Clear login form
    document.getElementById('login-username').value = '';
    document.getElementById('login-password').value = '';
    document.getElementById('login-error').style.display = 'none';
    switchAuthTab('login');
}

function resetSessionState() {
    currentUser = null;
    // Data caches
    players = []; events = []; messages = []; availability = {}; lineupCache = {};
    // Chat state
    allUsers = [];
    activeChatUserId = null;
    activeGroupId    = null;
    if (chatPollInterval)  { clearInterval(chatPollInterval);  chatPollInterval  = null; }
    if (groupPollInterval) { clearInterval(groupPollInterval); groupPollInterval = null; }
    // Clear chat UI
    const chatMessages = document.getElementById('chat-messages');
    const convList     = document.getElementById('conversations-list');
    const groupsList   = document.getElementById('groups-list');
    const chatHeader   = document.getElementById('chat-header');
    const msgInput     = document.getElementById('message-input');
    const sendBtn      = document.getElementById('send-btn');
    if (chatMessages) chatMessages.innerHTML = '<p class="empty-state">Select a conversation or start a new one</p>';
    if (convList)     convList.innerHTML     = '<p class="empty-state">No conversations yet</p>';
    if (groupsList)   groupsList.innerHTML   = '<p class="empty-state">No group chats yet</p>';
    if (chatHeader)   { chatHeader.style.display = 'none'; }
    if (msgInput)     { msgInput.disabled = true; msgInput.value = ''; }
    if (sendBtn)      sendBtn.disabled = true;
    // Clear announcements
    const annList = document.getElementById('announcements-list');
    if (annList) annList.innerHTML = '<p class="empty-state">No announcements yet.</p>';
    // Clear notifications and stop poll
    notifications = [];
    _notifCounter = 0;
    _lastSeenAnnId  = 0;
    _annInitialized = false;
    _knownGroupIds  = new Set();
    if (_notifPoll) { clearInterval(_notifPoll); _notifPoll = null; }
    renderNotifBadge();
    const notifPanel = document.getElementById('notif-panel');
    if (notifPanel) notifPanel.style.display = 'none';
}

function applyRoleRestrictions(role) {
    const isPlayer  = role === 'player';
    const isCoach   = role === 'coach';
    const isManager = role === 'manager';

    // Tabs hidden from players
    document.querySelector('.nav-item-lineup').style.display    = isPlayer ? 'none' : '';
    document.querySelector('.nav-item-analytics').style.display = isPlayer ? 'none' : '';

    // Staff tab: manager only
    document.querySelector('.nav-item-staff').style.display  = isManager ? '' : 'none';

    // Players tab: coach only
    document.querySelector('.nav-item-roster').style.display = isCoach ? '' : 'none';

    // Hide coach-only action buttons from non-coaches
    document.querySelectorAll('.coach-only').forEach(el => {
        el.style.display = isCoach ? '' : 'none';
    });

    // Hide coach-manager-only buttons from players
    document.querySelectorAll('.coach-manager-only').forEach(el => {
        el.style.display = isPlayer ? 'none' : '';
    });

    // Redirect away from restricted pages
    const activePage = document.querySelector('.page.active');
    if (activePage) {
        const id = activePage.id;
        if (isPlayer  && (id === 'lineup-page' || id === 'analytics-page' || id === 'staff-page'  || id === 'roster-page')) navigateToPage('dashboard');
        if (isCoach   && (id === 'staff-page'))  navigateToPage('dashboard');
        if (isManager && (id === 'roster-page')) navigateToPage('dashboard');
    }
}

// ==================== STAFF PAGE (manager only) ====================
async function loadStaffPage() {
    const grid = document.getElementById('staff-list');
    grid.innerHTML = '<p class="empty-state">Loading...</p>';

    const [coaches, managers] = await Promise.all([
        fetch('/api/accounts/coach/').then(r => r.json()),
        fetch('/api/accounts/manager/').then(r => r.json()),
    ]);
    const accounts = [...coaches, ...managers];

    if (accounts.length === 0) {
        grid.innerHTML = '<p class="empty-state">No staff accounts registered yet.</p>';
        return;
    }
    grid.innerHTML = accounts.map(a => `
        <div class="account-card">
            <div class="account-avatar role-${a.role}">${a.username.charAt(0).toUpperCase()}</div>
            <div class="account-info">
                <div class="account-username">${escapeHtml(a.username)}</div>
                <span class="account-role-badge role-${a.role}">${capitalize(a.role)}</span>
            </div>
        </div>
    `).join('');
}

// ==================== ROSTER PAGE (coach only) ====================
async function loadRosterPage() {
    const grid = document.getElementById('roster-list');
    grid.innerHTML = '<p class="empty-state">Loading...</p>';

    const accounts = await fetch('/api/accounts/player/').then(r => r.json());

    if (accounts.length === 0) {
        grid.innerHTML = '<p class="empty-state">No player accounts registered yet.</p>';
        return;
    }
    grid.innerHTML = accounts.map(a => `
        <div class="account-card">
            <div class="account-avatar role-${a.role}">${a.username.charAt(0).toUpperCase()}</div>
            <div class="account-info">
                <div class="account-username">${escapeHtml(a.username)}</div>
                <span class="account-role-badge role-${a.role}">${capitalize(a.role)}</span>
            </div>
        </div>
    `).join('');
}

function capitalize(str) {
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

async function loadAllData() {
    const [p, e, a] = await Promise.all([
        fetch('/api/players/').then(r => r.json()),
        fetch('/api/events/').then(r => r.json()),
        fetch('/api/availability/as_dict/').then(r => r.json()),
    ]);
    players      = p;
    events       = e;
    availability = a;
}

// ==================== NAVIGATION ====================
document.addEventListener('DOMContentLoaded', async function() {
    // Navigation click handlers (set up before auth check)
    const navLinks = document.querySelectorAll('.nav-link');
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            const pageName = this.getAttribute('data-page');
            navigateToPage(pageName);
        });
    });

    // Search functionality
    const searchInput = document.getElementById('player-search');
    if (searchInput) {
        searchInput.addEventListener('input', filterPlayers);
    }

    // Send message on Enter key
    const msgInput = document.getElementById('message-input');
    if (msgInput) {
        msgInput.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        });
    }

    // Check if user is already logged in (existing session)
    try {
        const resp = await fetch('/api/auth/me/');
        if (resp.ok) {
            const userData = await resp.json();
            await onAuthSuccess(userData);
            return; // app fully initialized inside onAuthSuccess
        }
    } catch (_) {}

    // Not logged in — show the auth overlay
    document.getElementById('auth-overlay').style.display = 'flex';
});

function navigateToPage(pageName) {
    // Hide all pages
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });

    // Remove active class from all nav links
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });

    // Show selected page
    document.getElementById(`${pageName}-page`).classList.add('active');

    // Add active class to clicked nav link
    document.querySelector(`[data-page="${pageName}"]`).classList.add('active');

    // Refresh data for specific pages
    if (pageName === 'analytics') {
        loadAnalytics();
    } else if (pageName === 'schedule') {
        calSelectedDate = null;
        eventsTab = 'upcoming';
        loadEvents();
    } else if (pageName === 'lineup') {
        updateLineupEventSelect();
    } else if (pageName === 'communication') {
        loadCommunicationPage();
    } else if (pageName === 'staff') {
        loadStaffPage();
    } else if (pageName === 'roster') {
        loadRosterPage();
    } else if (pageName === 'dashboard') {
        loadAnnouncements();
    } else {
        // Stop chat polling when leaving the communication page
        if (chatPollInterval) { clearInterval(chatPollInterval); chatPollInterval = null; }
    }
}

// ==================== DASHBOARD ====================
function updateDashboard() {
    // Filter to future events only (today inclusive)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const futureEvents = events.filter(e => new Date(e.date + 'T00:00:00') >= today)
        .sort((a, b) => new Date(a.date + 'T' + a.time) - new Date(b.date + 'T' + b.time));

    // Update stats
    document.getElementById('total-players').textContent  = players.length;
    document.getElementById('upcoming-events').textContent = futureEvents.length;

    // Calculate average attendance
    const avgAttendance = players.length > 0
        ? (players.reduce((sum, p) => sum + (p.attendance || 0), 0) / players.length * 100).toFixed(0)
        : 0;
    document.getElementById('avg-attendance').textContent = `${avgAttendance}%`;

    // Check for position alerts
    const alerts = checkPositionCoverage();
    document.getElementById('position-alerts').textContent = alerts.length;

    // Display alerts
    const alertsContainer = document.getElementById('alerts-container');
    if (alerts.length > 0) {
        alertsContainer.innerHTML = alerts.map(alert => `
            <div class="alert ${alert.type}">
                <span>${alert.icon}</span>
                <span>${alert.message}</span>
            </div>
        `).join('');
    } else {
        alertsContainer.innerHTML = '<p class="empty-state">No alerts at this time</p>';
    }

    // Display next 3 upcoming events
    const dashboardEvents = document.getElementById('dashboard-events');
    if (futureEvents.length > 0) {
        dashboardEvents.innerHTML = futureEvents.slice(0, 3).map(event => `
            <div class="event-card">
                <div class="event-header">
                    <h3>${event.name}</h3>
                    <span class="event-type ${event.type.toLowerCase()}">${event.type}</span>
                </div>
                <div class="event-info">
                    📅 ${formatDate(event.date)} at ${event.time.slice(0,5)}<br>
                    📍 ${event.location || 'No location'}
                </div>
            </div>
        `).join('');
    } else {
        dashboardEvents.innerHTML = '<p class="empty-state">No upcoming events</p>';
    }
}

// ==================== NOTIFICATIONS ====================
let notifications  = [];
let _notifCounter  = 0;
let _notifPoll     = null;
let _knownGroupIds = new Set();

const NOTIF_ICONS = {
    announcement: '📢',
    group:        '👥',
    message:      '💬',
};

function addNotif(type, text) {
    const icon = NOTIF_ICONS[type] || '🔔';
    notifications.unshift({ id: ++_notifCounter, type, icon, text, time: new Date() });
    renderNotifBadge();
}

function renderNotifBadge() {
    const badge = document.getElementById('notif-badge');
    if (!badge) return;
    badge.textContent    = notifications.length > 9 ? '9+' : notifications.length;
    badge.style.display  = notifications.length > 0 ? '' : 'none';
}

function toggleNotifPanel() {
    const panel = document.getElementById('notif-panel');
    const open  = panel.style.display === 'none';
    panel.style.display = open ? '' : 'none';
    if (open) renderNotifList();
}

function renderNotifList() {
    const el = document.getElementById('notif-list');
    if (!notifications.length) {
        el.innerHTML = '<p class="empty-state" style="padding:12px">No notifications</p>';
        return;
    }
    el.innerHTML = notifications.map(n => `
        <div class="notif-item">
            <span class="notif-icon">${n.icon}</span>
            <div class="notif-body">
                <span class="notif-text">${n.text}</span>
                <span class="notif-time">${n.time.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</span>
            </div>
        </div>
    `).join('');
}

function clearNotifs() {
    notifications = [];
    renderNotifBadge();
    renderNotifList();
}

async function startNotifPolling() {
    if (_notifPoll) clearInterval(_notifPoll);
    // Await the initial group snapshot so _knownGroupIds is ready before first poll
    try {
        const resp = await fetch('/api/groups/');
        if (resp.ok) {
            const groups = await resp.json();
            _knownGroupIds = new Set(groups.map(g => g.id));
        }
    } catch (_) {}
    _notifPoll = setInterval(pollNotifs, 10000);
}

async function pollNotifs() {
    if (!currentUser) return;
    try { await checkNewAnnouncements(); } catch (_) {}
    // Check if added to a new group by someone else
    try {
        const resp = await fetch('/api/groups/');
        if (resp.ok) {
            const groups = await resp.json();
            groups.forEach(g => {
                if (!_knownGroupIds.has(g.id) && g.created_by !== currentUser.username) {
                    addNotif('group', `You were added to group "${g.name}"`);
                }
                _knownGroupIds.add(g.id);
            });
            const currentIds = new Set(groups.map(g => g.id));
            _knownGroupIds.forEach(id => { if (!currentIds.has(id)) _knownGroupIds.delete(id); });
        }
    } catch (_) {}
}

// ==================== ANNOUNCEMENTS ====================
let _lastSeenAnnId = 0;
let _annInitialized = false;  // true after first load — don't notify for pre-existing items

async function loadAnnouncements() {
    const resp = await fetch('/api/announcements/');
    if (!resp.ok) return;
    const items = await resp.json();
    const el = document.getElementById('announcements-list');

    if (!items.length) {
        el.innerHTML = '<p class="empty-state">No announcements yet.</p>';
        // Still mark as initialized so the poll can run
        _annInitialized = true;
        return;
    }

    // On first load: restore the last seen ID for this user from localStorage
    if (!_annInitialized) {
        const storageKey = `lastSeenAnnId_${currentUser.id}`;
        const saved = parseInt(localStorage.getItem(storageKey) || '0', 10);
        _lastSeenAnnId = saved;

        // Notify only for announcements newer than what this user last saw
        items.forEach(a => {
            if (a.id > _lastSeenAnnId && a.author_username !== currentUser.username) {
                addNotif('announcement', `${a.author_username}: ${a.content}`);
            }
        });
        _lastSeenAnnId = Math.max(...items.map(a => a.id), _lastSeenAnnId);
        localStorage.setItem(storageKey, _lastSeenAnnId);
        _annInitialized = true;
    }

    _renderAnnouncementsList(items, el);
}

function _renderAnnouncementsList(items, el) {
    el = el || document.getElementById('announcements-list');
    if (!el) return;
    el.innerHTML = items.map(a => `
        <div class="announcement-card">
            <div class="ann-header">
                <strong>${a.author_username}</strong>
                <span class="ann-time">${new Date(a.created_at).toLocaleString()}</span>
                ${currentUser && a.author_username === currentUser.username
                    ? `<button class="btn-icon" onclick="deleteAnnouncement(${a.id})">✕</button>` : ''}
            </div>
            <div class="ann-body">${a.content}</div>
        </div>
    `).join('');
}

async function checkNewAnnouncements() {
    if (!currentUser || !_annInitialized) return;
    const resp = await fetch('/api/announcements/');
    if (!resp.ok) return;
    const items = await resp.json();
    if (!items.length) return;

    let hasNew = false;
    items.forEach(a => {
        if (a.id > _lastSeenAnnId && a.author_username !== currentUser.username) {
            addNotif('announcement', `${a.author_username}: ${a.content}`);
            hasNew = true;
        }
    });
    _lastSeenAnnId = Math.max(...items.map(a => a.id), _lastSeenAnnId);
    if (currentUser) localStorage.setItem(`lastSeenAnnId_${currentUser.id}`, _lastSeenAnnId);

    // Re-render the announcements list if there are new ones
    if (hasNew) _renderAnnouncementsList(items);
}

function showPostAnnouncementModal() {
    document.getElementById('announcement-content').value = '';
    openModal('announcement-modal');
}

async function submitAnnouncement() {
    const content = document.getElementById('announcement-content').value.trim();
    if (!content) return;
    const resp = await fetch('/api/announcements/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
        body: JSON.stringify({ content }),
    });
    if (resp.ok) {
        closeModal('announcement-modal');
        loadAnnouncements();
    }
}

async function deleteAnnouncement(id) {
    if (!confirm('Delete this announcement?')) return;
    await fetch(`/api/announcements/${id}/`, {
        method: 'DELETE',
        headers: { 'X-CSRFToken': getCookie('csrftoken') },
    });
    loadAnnouncements();
}

function checkPositionCoverage() {
    const alerts = [];
    const positions = ['Setter', 'Libero', 'Middle Blocker', 'Outside Hitter', 'Opposite'];

    positions.forEach(position => {
        const count = players.filter(p => p.position === position).length;
        const requiredCount = position === 'Middle Blocker' || position === 'Outside Hitter' ? 2 : 1;

        if (count < requiredCount) {
            alerts.push({
                type: 'alert-danger',
                icon: '⚠️',
                message: `Critical: Only ${count} ${position}(s) available. Need at least ${requiredCount}.`
            });
        } else if (count === requiredCount) {
            alerts.push({
                type: 'alert-warning',
                icon: '⚡',
                message: `Warning: ${position} position has minimal coverage (${count} player${count > 1 ? 's' : ''}).`
            });
        }
    });

    return alerts;
}

// ==================== MEMBERS MANAGEMENT ====================
function loadPlayers() {
    const grid = document.getElementById('players-grid');
    const filtered = filterPlayersList();

    if (filtered.length === 0) {
        grid.innerHTML = '<p class="empty-state">No players found</p>';
        return;
    }

    grid.innerHTML = filtered.map(player => `
        <div class="player-card" data-player-id="${player.id}">
            <div class="player-header">
                <div class="player-avatar">${player.name.split(' ').map(n => n[0]).join('')}</div>
                <div class="player-info">
                    <h3>${player.name}</h3>
                    <span class="player-badge">${player.position}</span>
                </div>
            </div>
            <div class="player-details">
                <div class="player-detail">
                    <strong>Age:</strong> <span>${player.age}</span>
                </div>
                <div class="player-detail">
                    <strong>Skill Level:</strong> <span>${player.skillLevel}</span>
                </div>
                <div class="player-detail">
                    <strong>Attendance:</strong> <span>${(player.attendance * 100).toFixed(0)}%</span>
                </div>
                <div class="player-detail">
                    <strong>Performance:</strong> <span>${player.performance}/100</span>
                </div>
                <div class="player-detail">
                    <strong>Email:</strong> <span>${player.email || 'N/A'}</span>
                </div>
            </div>
            <div class="player-actions">
                <button class="btn btn-primary" onclick="viewPlayerDetails(${player.id})">View</button>
                ${currentUser && currentUser.role === 'coach' ? `<button class="btn btn-warning" onclick="showEditStatsModal(${player.id})">Edit Stats</button>` : ''}
                ${currentUser && currentUser.role !== 'player' ? `<button class="btn btn-danger" onclick="deletePlayer(${player.id})">Delete</button>` : ''}
            </div>
        </div>
    `).join('');
}

function filterPlayersList() {
    const searchTerm = document.getElementById('player-search')?.value.toLowerCase() || '';
    const positionFilter = document.getElementById('position-filter')?.value || 'all';

    return players.filter(player => {
        const matchesSearch = player.name.toLowerCase().includes(searchTerm) ||
                            player.position.toLowerCase().includes(searchTerm);
        const matchesPosition = positionFilter === 'all' || player.position === positionFilter;
        return matchesSearch && matchesPosition;
    });
}

function filterPlayers() {
    loadPlayers();
}

function showAddPlayerModal() {
    openModal('add-player-modal');
}

function openModal(modalId) {
    const el = document.getElementById(modalId);
    el.style.display = '';   // clear any inline override so CSS class takes effect
    el.classList.add('show');
}

function closeModal(modalId) {
    const el = document.getElementById(modalId);
    el.classList.remove('show');
    el.style.display = 'none';
}

async function addPlayer(event) {
    event.preventDefault();
    const form = event.target;
    const formData = new FormData(form);

    const payload = {
        name:          formData.get('name'),
        age:           parseInt(formData.get('age')),
        position:      formData.get('position'),
        skillLevel:    formData.get('skillLevel'),
        email:         formData.get('email') || '',
        phone:         formData.get('phone') || '',
        emergencyName: formData.get('emergencyName') || '',
        emergencyPhone:formData.get('emergencyPhone') || '',
    };

    const response = await fetch('/api/players/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCookie('csrftoken'),
        },
        body: JSON.stringify(payload),
    });

    const savedPlayer = await response.json();
    players.push(savedPlayer);

    // Refresh availability cache so new player shows in lineups
    availability = await fetch('/api/availability/as_dict/').then(r => r.json());

    form.reset();
    closeModal('add-player-modal');
    loadPlayers();
    updateDashboard();
    updateLineupEventSelect();
    updateDevPlayerSelect();
}

async function deletePlayer(playerId) {
    if (confirm('Are you sure you want to delete this player?')) {
        await fetch(`/api/players/${playerId}/`, {
            method: 'DELETE',
            headers: { 'X-CSRFToken': getCookie('csrftoken') },
        });
        players = players.filter(p => p.id !== playerId);
        loadPlayers();
        updateDashboard();
    }
}

function showEditStatsModal(playerId) {
    const player = players.find(p => p.id === playerId);
    if (!player) return;

    document.getElementById('edit-stats-player-id').value  = playerId;
    document.getElementById('edit-stats-player-name').textContent = player.name;

    // Populate sliders + value displays
    const stats = [
        { key: 'performance',      value: player.performance,              min: 0,   max: 100 },
        { key: 'attendance',       value: Math.round(player.attendance * 100), min: 0, max: 100 },
        { key: 'skill_serving',    value: player.skills?.serving   ?? 70,  min: 0,   max: 100 },
        { key: 'skill_passing',    value: player.skills?.passing   ?? 70,  min: 0,   max: 100 },
        { key: 'skill_setting',    value: player.skills?.setting   ?? 70,  min: 0,   max: 100 },
        { key: 'skill_blocking',   value: player.skills?.blocking  ?? 70,  min: 0,   max: 100 },
        { key: 'skill_attacking',  value: player.skills?.attacking ?? 70,  min: 0,   max: 100 },
    ];
    stats.forEach(({ key, value }) => {
        const slider  = document.getElementById(`edit-${key}`);
        const display = document.getElementById(`edit-${key}-val`);
        if (slider)  slider.value    = value;
        if (display) display.textContent = value;
    });

    openModal('edit-stats-modal');
}

function updateSliderDisplay(key) {
    const val = document.getElementById(`edit-${key}`).value;
    document.getElementById(`edit-${key}-val`).textContent = val;
}

async function savePlayerStats() {
    const playerId = parseInt(document.getElementById('edit-stats-player-id').value);
    const payload  = {
        performance:     parseInt(document.getElementById('edit-performance').value),
        attendance:      parseInt(document.getElementById('edit-attendance').value) / 100,
        skill_serving:   parseInt(document.getElementById('edit-skill_serving').value),
        skill_passing:   parseInt(document.getElementById('edit-skill_passing').value),
        skill_setting:   parseInt(document.getElementById('edit-skill_setting').value),
        skill_blocking:  parseInt(document.getElementById('edit-skill_blocking').value),
        skill_attacking: parseInt(document.getElementById('edit-skill_attacking').value),
    };

    const resp = await fetch(`/api/players/${playerId}/`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCookie('csrftoken'),
        },
        body: JSON.stringify(payload),
    });

    if (resp.ok) {
        // Refresh the player in the local cache with a fresh read
        const updated = await fetch(`/api/players/${playerId}/`).then(r => r.json());
        const idx = players.findIndex(p => p.id === playerId);
        if (idx !== -1) players[idx] = updated;
        closeModal('edit-stats-modal');
        loadPlayers();
        updateDashboard();
        lineupCache = {}; // invalidate lineup cache — stats changed
    }
}

function viewPlayerDetails(playerId) {
    const player = players.find(p => p.id === playerId);
    if (player) {
        navigateToPage('development');
        document.getElementById('dev-player-select').value = playerId;
        loadPlayerDevelopment();
    }
}

// ==================== SMART LINEUP PLANNER ====================
function updateLineupEventSelect() {
    const select = document.getElementById('lineup-event-select');
    select.innerHTML = '<option value="">Choose an event...</option>' +
        events.map(event => `
            <option value="${event.id}">${event.name} - ${formatDate(event.date)}</option>
        `).join('');

    // Re-attach listener cleanly (replace the element's onchange to avoid duplicates)
    select.onchange = resetLineupDisplay;
}

function resetLineupDisplay() {
    const eventId = document.getElementById('lineup-event-select').value;

    // If a lineup was previously generated for this event, restore it
    if (eventId && lineupCache[eventId]) {
        const { lineup, event, availableCount } = lineupCache[eventId];
        displayPositionAlerts(players.filter(p => availability[`${p.id}_${eventId}`] !== false), event);
        displayLineupHeader(event, availableCount);
        displayLineup(lineup);
        generateRotationSuggestions(lineup, event);
        return;
    }

    // Otherwise show empty state
    const existingHeader = document.querySelector('.lineup-event-header');
    if (existingHeader) existingHeader.remove();

    document.getElementById('position-alerts-section').innerHTML = '';

    document.querySelectorAll('#starting-lineup .position-slot .player-slot').forEach(slot => {
        slot.classList.remove('filled');
        slot.classList.add('empty');
        slot.textContent = 'Not assigned';
    });

    document.getElementById('bench-players').innerHTML = '<p class="empty-state">No bench players assigned</p>';
    document.getElementById('rotation-planner').innerHTML = '<p class="info-text">Generate a lineup first to see rotation suggestions</p>';
}

function generateLineup() {
    const eventId = document.getElementById('lineup-event-select').value;

    if (!eventId) {
        alert('Please select an event first');
        return;
    }

    const event = events.find(e => e.id == eventId);

    // Get available players for this event
    const availablePlayers = players.filter(player => {
        const key = `${player.id}_${eventId}`;
        return availability[key] !== false;
    });

    // Check position coverage and show alerts
    displayPositionAlerts(availablePlayers, event);

    // Generate optimal lineup using event-specific algorithm
    const lineup = generateOptimalLineup(availablePlayers, event);

    // Cache the result so switching back to this event restores it
    lineupCache[eventId] = { lineup, event, availableCount: availablePlayers.length };

    // Display the lineup with event context
    displayLineupHeader(event, availablePlayers.length);
    displayLineup(lineup);
    _showLineupButtons(true);

    // Generate rotation suggestions
    generateRotationSuggestions(lineup, event);
}

function displayPositionAlerts(availablePlayers, event) {
    const alertsSection = document.getElementById('position-alerts-section');
    const alerts = [];

    const positionRequirements = {
        'Setter': 1,
        'Libero': 1,
        'Middle Blocker': 2,
        'Outside Hitter': 2,
        'Opposite': 1
    };

    Object.entries(positionRequirements).forEach(([position, required]) => {
        const available = availablePlayers.filter(p => p.position === position).length;

        if (available === 0) {
            alerts.push({
                type: 'alert-danger',
                message: `🚨 CRITICAL: No ${position} available for ${event.name}!`
            });
        } else if (available < required) {
            alerts.push({
                type: 'alert-warning',
                message: `⚠️ WARNING: Only ${available} ${position}(s) available. Need ${required}.`
            });
        } else if (available === required) {
            alerts.push({
                type: 'alert-info',
                message: `ℹ️ INFO: ${position} position has exactly ${required} player(s). No backup available.`
            });
        }
    });

    if (alerts.length > 0) {
        alertsSection.innerHTML = alerts.map(alert => `
            <div class="alert ${alert.type}">${alert.message}</div>
        `).join('');
    } else {
        alertsSection.innerHTML = '<div class="alert alert-success">✅ All positions are well covered!</div>';
    }
}

// Returns a scoring weight config based on event type
function getEventWeights(eventType) {
    switch ((eventType || '').toLowerCase()) {
        case 'match':
            // Pure competitive: performance + position-specific key skill
            return { performance: 0.6, skill: 0.3, attendance: 0.1 };
        case 'tournament':
            // Tournament: performance matters most, but attendance/stamina counts
            return { performance: 0.55, skill: 0.3, attendance: 0.15 };
        case 'training':
            // Training: rotate more — attendance reliability matters, give development players a chance
            return { performance: 0.3, skill: 0.3, attendance: 0.4 };
        default:
            return { performance: 0.5, skill: 0.3, attendance: 0.2 };
    }
}

// Returns the most relevant skill score for a player's position
function getPositionKeySkill(player) {
    if (!player.skills) return 70;
    const s = player.skills;
    switch (player.position) {
        case 'Setter':           return (s.setting   * 0.6 + s.passing  * 0.4);
        case 'Libero':           return (s.passing   * 0.7 + s.serving  * 0.3);
        case 'Defensive Specialist': return (s.passing * 0.6 + s.serving * 0.4);
        case 'Outside Hitter':   return (s.attacking * 0.5 + s.passing  * 0.3 + s.serving * 0.2);
        case 'Opposite':         return (s.attacking * 0.6 + s.blocking * 0.4);
        case 'Middle Blocker':   return (s.blocking  * 0.6 + s.attacking * 0.4);
        default:                 return getSkillScore(player);
    }
}

function generateOptimalLineup(availablePlayers, event) {
    const lineup = {
        starting: {},
        bench: []
    };

    const weights = getEventWeights(event ? event.type : '');

    // Score players using event-type weights
    const scoredPlayers = availablePlayers.map(p => ({
        player: p,
        score: p.performance        * weights.performance
             + getPositionKeySkill(p) * weights.skill
             + (p.attendance * 100)  * weights.attendance
    }));

    // Sort descending by score
    scoredPlayers.sort((a, b) => b.score - a.score);
    const sortedPlayers = scoredPlayers.map(s => s.player);

    // Assign positions based on volleyball requirements
    const positions = {
        'Setter': 1,
        'Libero': 1,
        'Middle Blocker': 2,
        'Outside Hitter': 2,
        'Opposite': 1
    };

    Object.entries(positions).forEach(([position, count]) => {
        const positionPlayers = sortedPlayers.filter(p =>
            p.position === position && !lineup.starting[p.id]
        );

        for (let i = 0; i < Math.min(count, positionPlayers.length); i++) {
            lineup.starting[positionPlayers[i].id] = {
                player: positionPlayers[i],
                position: position,
                score: scoredPlayers.find(s => s.player.id === positionPlayers[i].id).score
            };
        }
    });

    // Remaining players go to bench, sorted by score
    lineup.bench = sortedPlayers.filter(p => !lineup.starting[p.id]);

    return lineup;
}

function getSkillScore(player) {
    if (!player.skills) return 70;
    const skills = Object.values(player.skills);
    return skills.reduce((sum, val) => sum + val, 0) / skills.length;
}

function displayLineupHeader(event, availableCount) {
    const startingDiv = document.getElementById('starting-lineup');
    const existingHeader = startingDiv.previousElementSibling;
    if (existingHeader && existingHeader.classList.contains('lineup-event-header')) {
        existingHeader.remove();
    }

    const typeDescriptions = {
        'match':      { label: 'Match',            note: 'Best performers selected — competitive priority.' },
        'tournament': { label: 'Tournament',        note: 'High stamina & top skill prioritised for multi-game day.' },
        'training':   { label: 'Training Session',  note: 'Development focus — reliable attendance weighted higher.' },
        'meeting':    { label: 'Team Meeting',       note: 'Full squad attendance expected.' },
    };
    const typeKey = (event.type || '').toLowerCase();
    const info = typeDescriptions[typeKey] || { label: event.type, note: 'Balanced lineup generated.' };

    const header = document.createElement('div');
    header.className = 'lineup-event-header';
    header.innerHTML = `
        <div class="event-context-banner">
            <span class="event-type-badge ${typeKey}">${info.label}</span>
            <strong>${event.name}</strong> &mdash; ${formatDate(event.date)} at ${event.time.slice(0,5)}
            <br><small>${info.note} ${availableCount} player(s) available.</small>
        </div>
    `;
    startingDiv.parentElement.insertBefore(header, startingDiv);
}

function displayLineup(lineup) {
    const startingDiv = document.getElementById('starting-lineup');
    const positionSlots = startingDiv.querySelectorAll('.position-slot');

    // Reset all slots
    positionSlots.forEach(slot => {
        const playerSlot = slot.querySelector('.player-slot');
        playerSlot.classList.remove('filled');
        playerSlot.classList.add('empty');
        playerSlot.textContent = 'Not assigned';
    });

    // Fill assigned positions
    const positions = ['Setter', 'Libero', 'Middle Blocker', 'Middle Blocker', 'Outside Hitter', 'Outside Hitter', 'Opposite'];
    const assignedPositions = {};

    Object.values(lineup.starting).forEach(assignment => {
        const position = assignment.position;
        if (!assignedPositions[position]) {
            assignedPositions[position] = [];
        }
        assignedPositions[position].push(assignment); // push full assignment {player, position, score}
    });

    positionSlots.forEach((slot, index) => {
        const position = positions[index];
        const slotNumber = positions.slice(0, index + 1).filter(p => p === position).length - 1;

        if (assignedPositions[position] && assignedPositions[position][slotNumber]) {
            const assignment = assignedPositions[position][slotNumber];
            const player = assignment.player || assignment; // handle both shapes
            const score  = assignment.score != null ? assignment.score.toFixed(1) : player.performance;
            const playerSlot = slot.querySelector('.player-slot');
            playerSlot.classList.remove('empty');
            playerSlot.classList.add('filled');
            playerSlot.innerHTML = `
                <strong>${player.name}</strong><br>
                <small>Performance: ${player.performance}/100 &bull; Score: ${score}</small>
            `;
        }
    });

    // Display bench players
    const benchDiv = document.getElementById('bench-players');
    if (lineup.bench.length > 0) {
        benchDiv.innerHTML = lineup.bench.map(player => `
            <div class="bench-player">
                <strong>${player.name}</strong> - ${player.position}<br>
                <small>Performance: ${player.performance}/100 | Attendance: ${(player.attendance * 100).toFixed(0)}%</small>
            </div>
        `).join('');
    } else {
        benchDiv.innerHTML = '<p class="empty-state">No bench players available</p>';
    }
}

function generateRotationSuggestions(lineup, event) {
    const rotationDiv = document.getElementById('rotation-planner');

    if (Object.keys(lineup.starting).length === 0) {
        rotationDiv.innerHTML = '<p class="info-text">Generate a lineup first to see rotation suggestions</p>';
        return;
    }

    const eventType = (event && event.type || '').toLowerCase();
    const benchNames = lineup.bench.map(p => p.name).join(', ') || 'None';

    let suggestions = [];

    if (eventType === 'match') {
        suggestions = [
            { title: 'First Set — Hold Starters', description: 'Keep the starting lineup for full chemistry. Substitutions only if a player is below 70% effectiveness.' },
            { title: 'Tactical Timeout Sub', description: 'If trailing by 5+ points, rotate in the highest-scoring bench player matching the struggling position.' },
            { title: 'Closing Set', description: 'Return best performers for the final set — prioritise players with highest performance ratings.' },
            { title: 'Available Substitutes', description: benchNames !== 'None' ? benchNames : 'No bench players available for this event.' },
        ];
    } else if (eventType === 'tournament') {
        suggestions = [
            { title: 'Game 1 — Best Lineup', description: 'Open with the strongest starting six to set the tone and secure early points in the bracket.' },
            { title: 'Game 2 — Manage Fatigue', description: 'Rotate at least 2 bench players to prevent fatigue. Prioritise substituting high-attendance players who need rest.' },
            { title: 'Finals Strategy', description: 'Return all top performers for elimination rounds — attendance score and stamina weighting applied automatically.' },
            { title: 'Tournament Bench Pool', description: benchNames !== 'None' ? `Keep fresh: ${benchNames}` : 'No bench players available.' },
        ];
    } else if (eventType === 'training') {
        suggestions = [
            { title: 'Development Focus', description: 'Rotate all bench players into drills — training lineup prioritises attendance reliability, not just raw performance.' },
            { title: 'Skill Drills Split', description: 'Split squad into position groups: Setters & Liberos on passing drills; Hitters & Blockers on attack/block sequences.' },
            { title: 'Playing Time Equity', description: 'Ensure every player gets equal time in scrimmage sets — this is a development session, not a competition.' },
            { title: 'Bench Integration', description: benchNames !== 'None' ? `Prioritise floor time for: ${benchNames}` : 'Full squad in starting lineup — no bench this session.' },
        ];
    } else {
        suggestions = [
            { title: 'Balanced Rotation', description: 'Maintain starting lineup and substitute bench players at natural breaks.' },
            { title: 'Playing Time Equity', description: 'Ensure all players get at least 40% playing time for fair distribution.' },
            { title: 'Available Substitutes', description: benchNames !== 'None' ? benchNames : 'No bench players available.' },
        ];
    }

    rotationDiv.innerHTML = suggestions.map(suggestion => `
        <div class="rotation-suggestion">
            <h4>${suggestion.title}</h4>
            <p>${suggestion.description}</p>
        </div>
    `).join('');
}

// ==================== SCHEDULE & EVENTS ====================
// ==================== CALENDAR ====================
let calYear  = new Date().getFullYear();
let calMonth = new Date().getMonth(); // 0-based
let calSelectedDate = null; // 'YYYY-MM-DD' or null = show all
let eventsTab = 'upcoming'; // 'upcoming' | 'past'

function loadEvents() {
    renderCalendar();
    renderEventsList(calSelectedDate);
}

function changeMonth(delta) {
    calMonth += delta;
    if (calMonth > 11) { calMonth = 0;  calYear++; }
    if (calMonth < 0)  { calMonth = 11; calYear--; }
    calSelectedDate = null;
    renderCalendar();
    renderEventsList(null);
}

function renderCalendar() {
    const label = document.getElementById('cal-month-label');
    const grid  = document.getElementById('cal-grid');
    if (!label || !grid) return;

    const monthNames = ['January','February','March','April','May','June',
                        'July','August','September','October','November','December'];
    label.textContent = `${monthNames[calMonth]} ${calYear}`;

    // Build a set of dates that have events: 'YYYY-MM-DD'
    const eventDates = {};
    events.forEach(ev => {
        if (!eventDates[ev.date]) eventDates[ev.date] = [];
        eventDates[ev.date].push(ev);
    });

    const firstDay  = new Date(calYear, calMonth, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const today     = new Date();
    const todayStr  = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;

    const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    let html = dayNames.map(d => `<div class="cal-day-name">${d}</div>`).join('');

    // Empty cells before month starts
    for (let i = 0; i < firstDay; i++) html += `<div class="cal-cell empty"></div>`;

    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${calYear}-${String(calMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        const hasEvents = !!eventDates[dateStr];
        const isToday   = dateStr === todayStr;
        const isSelected = dateStr === calSelectedDate;

        let cls = 'cal-cell';
        if (hasEvents)   cls += ' has-events';
        if (isToday)     cls += ' today';
        if (isSelected)  cls += ' selected';

        const dots = hasEvents
            ? `<div class="cal-dots">${eventDates[dateStr].map(e => `<span class="cal-dot ${e.type.toLowerCase()}"></span>`).join('')}</div>`
            : '';

        html += `<div class="${cls}" onclick="selectCalDate('${dateStr}')">
                    <span class="cal-day-num">${d}</span>
                    ${dots}
                 </div>`;
    }

    grid.innerHTML = html;
}

function selectCalDate(dateStr) {
    calSelectedDate = calSelectedDate === dateStr ? null : dateStr;
    renderCalendar();
    renderEventsList(calSelectedDate);
}

function switchEventsTab(tab) {
    eventsTab = tab;
    calSelectedDate = null;
    document.getElementById('etab-upcoming').classList.toggle('active', tab === 'upcoming');
    document.getElementById('etab-past').classList.toggle('active',    tab === 'past');
    renderCalendar();
    renderEventsList(null);
}

function renderEventsList(filterDate) {
    const eventsList = document.getElementById('events-list');
    const title      = document.getElementById('cal-events-title');
    if (!eventsList) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Sort: upcoming ascending, past descending (most recent first)
    let filtered = [...events].sort((a, b) => {
        const da = new Date(`${a.date}T${a.time}`);
        const db = new Date(`${b.date}T${b.time}`);
        return eventsTab === 'past' ? db - da : da - db;
    });

    // Apply upcoming / past filter
    if (!filterDate) {
        if (eventsTab === 'upcoming') {
            filtered = filtered.filter(e => new Date(e.date + 'T00:00:00') >= today);
        } else {
            filtered = filtered.filter(e => new Date(e.date + 'T00:00:00') < today);
        }
    }

    // Apply selected-day filter (overrides tab filter — show all events on that day)
    if (filterDate) {
        filtered = [...events].filter(e => e.date === filterDate)
            .sort((a, b) => a.time.localeCompare(b.time));
        const d = new Date(filterDate + 'T00:00:00');
        title.textContent = `Events on ${d.toLocaleDateString(undefined, { weekday:'long', month:'long', day:'numeric', year:'numeric' })}`;
    } else {
        title.textContent = eventsTab === 'upcoming' ? 'Upcoming Events' : 'Past Events';
    }

    if (filtered.length === 0) {
        eventsList.innerHTML = filterDate
            ? '<p class="empty-state">No events on this day</p>'
            : eventsTab === 'upcoming'
                ? '<p class="empty-state">No upcoming events</p>'
                : '<p class="empty-state">No past events</p>';
        return;
    }

    eventsList.innerHTML = filtered.map(event => {
        const isPast = new Date(event.date + 'T00:00:00') < today;
        return `
        <div class="event-card ${isPast ? 'event-past' : ''}">
            <div class="event-header">
                <div>
                    <h3>${event.name}</h3>
                    <div class="event-info">
                        📅 ${formatDate(event.date)} at ${event.time.slice(0,5)}<br>
                        📍 ${event.location || 'No location'}
                        ${event.notes ? `<br>📝 ${event.notes}` : ''}
                    </div>
                </div>
                <span class="event-type ${event.type.toLowerCase()}">${event.type}</span>
            </div>
            <div style="margin-top: 15px;">
                <button class="btn btn-primary" onclick="viewEventLineup(${event.id})">View Lineup</button>
                ${currentUser && currentUser.role !== 'player' ? `<button class="btn btn-warning" onclick="showEditEventModal(${event.id})">Edit</button>` : ''}
                ${currentUser && currentUser.role === 'coach' ? `<button class="btn btn-success" onclick="showAttendanceModal(${event.id})">Attendance</button>` : ''}
                ${currentUser && currentUser.role !== 'player' ? `<button class="btn btn-danger" onclick="deleteEvent(${event.id})">Delete</button>` : ''}
            </div>
        </div>`;
    }).join('');
}

function showAddEventModal() {
    document.getElementById('add-event-error').style.display = 'none';
    openModal('add-event-modal');
}

async function addEvent(event) {
    event.preventDefault();
    const form    = event.target;
    const formData = new FormData(form);
    const errEl   = document.getElementById('add-event-error');
    errEl.style.display = 'none';

    // Validate date is not in the past
    const chosenDate = new Date(formData.get('date'));
    const today      = new Date();
    today.setHours(0, 0, 0, 0);
    if (chosenDate < today) {
        errEl.textContent = 'Event date cannot be in the past. Please choose today or a future date.';
        errEl.style.display = 'block';
        return;
    }

    const newDate = formData.get('date');
    const newTime = formData.get('time');

    // Check for date+time conflict — normalize both to HH:MM before comparing
    const toHHMM = t => t ? t.slice(0, 5) : '';
    const conflict = events.find(e => e.date === newDate && toHHMM(e.time) === toHHMM(newTime));
    if (conflict) {
        errEl.textContent = `Time conflict: "${conflict.name}" is already scheduled on ${formatDate(newDate)} at ${toHHMM(newTime)}. Please choose a different time.`;
        errEl.style.display = 'block';
        return;
    }

    const payload = {
        name:     formData.get('name'),
        type:     formData.get('type'),
        date:     newDate,
        time:     newTime,
        location: formData.get('location') || '',
        notes:    formData.get('notes') || '',
    };

    const response = await fetch('/api/events/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCookie('csrftoken'),
        },
        body: JSON.stringify(payload),
    });

    const savedEvent = await response.json();
    events.push(savedEvent);

    // Refresh availability cache so new event is included in lineups
    availability = await fetch('/api/availability/as_dict/').then(r => r.json());

    form.reset();
    closeModal('add-event-modal');
    loadEvents();
    updateDashboard();
    updateLineupEventSelect();
}

async function deleteEvent(eventId) {
    if (confirm('Are you sure you want to delete this event?')) {
        await fetch(`/api/events/${eventId}/`, {
            method: 'DELETE',
            headers: { 'X-CSRFToken': getCookie('csrftoken') },
        });
        events = events.filter(e => e.id !== eventId);
        loadEvents();
        updateDashboard();
    }
}

function viewEventLineup(eventId) {
    navigateToPage('lineup');
    document.getElementById('lineup-event-select').value = eventId;
    generateLineup();
}

// ==================== LINEUP SAVE/LOAD ====================
async function saveCurrentLineup() {
    const eventId = document.getElementById('lineup-event-select').value;
    if (!eventId || !lineupCache[eventId]) return;
    const { lineup } = lineupCache[eventId];
    const resp = await fetch(`/api/lineups/${eventId}/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
        body: JSON.stringify({ lineup_json: lineup }),
    });
    const statusEl = document.getElementById('lineup-save-status');
    if (resp.ok) {
        statusEl.textContent = 'Saved!';
        setTimeout(() => { statusEl.textContent = ''; }, 2500);
    } else {
        statusEl.style.color = '#e74c3c';
        statusEl.textContent = 'Save failed.';
    }
}

async function loadSavedLineup() {
    const eventId = document.getElementById('lineup-event-select').value;
    if (!eventId) return;
    const resp = await fetch(`/api/lineups/${eventId}/`);
    if (!resp.ok) return;
    const data = await resp.json();
    if (!data || !data.lineup_json) {
        alert('No saved lineup for this event.');
        return;
    }
    const event = events.find(e => e.id === +eventId);
    lineupCache[eventId] = { lineup: data.lineup_json, event, availableCount: data.lineup_json.length };
    displayLineup(data.lineup_json);
    if (event) displayLineupHeader(event, data.lineup_json.length);
}

function _showLineupButtons(show) {
    document.getElementById('save-lineup-btn').style.display = show ? '' : 'none';
    document.getElementById('load-lineup-btn').style.display = show ? '' : 'none';
    document.getElementById('save-tmpl-btn').style.display   = (show && currentUser && currentUser.role === 'coach') ? '' : 'none';
}

// ==================== LINEUP TEMPLATES (SCRUM-43) ====================
function showSaveTemplateModal() {
    document.getElementById('template-name').value = '';
    openModal('save-template-modal');
}

async function submitSaveTemplate() {
    const name = document.getElementById('template-name').value.trim();
    if (!name) return;
    const eventId = document.getElementById('lineup-event-select').value;
    if (!eventId || !lineupCache[eventId]) return;
    const { lineup } = lineupCache[eventId];
    const resp = await fetch('/api/lineup-templates/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
        body: JSON.stringify({ name, lineup_json: lineup }),
    });
    if (resp.ok) {
        closeModal('save-template-modal');
        document.getElementById('lineup-save-status').textContent = 'Template saved!';
        setTimeout(() => { document.getElementById('lineup-save-status').textContent = ''; }, 2500);
    }
}

async function showLoadTemplateModal() {
    const resp = await fetch('/api/lineup-templates/');
    const templates = resp.ok ? await resp.json() : [];
    const el = document.getElementById('templates-list');
    if (!templates.length) {
        el.innerHTML = '<p class="empty-state">No saved templates.</p>';
    } else {
        el.innerHTML = templates.map(t => `
            <div class="att-row">
                <div>
                    <strong>${t.name}</strong>
                    <div style="font-size:0.8em;color:#888">${new Date(t.created_at).toLocaleDateString()}</div>
                </div>
                <div style="display:flex;gap:6px;">
                    <button class="btn btn-primary btn-sm" onclick="applyTemplate(${t.id})">Load</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteTemplate(${t.id})">Delete</button>
                </div>
            </div>
        `).join('');
    }
    openModal('load-template-modal');
}

async function applyTemplate(tmplId) {
    const resp = await fetch('/api/lineup-templates/');
    if (!resp.ok) return;
    const templates = await resp.json();
    const tmpl = templates.find(t => t.id === tmplId);
    if (!tmpl) return;
    const eventId = document.getElementById('lineup-event-select').value;
    const event = events.find(e => e.id === +eventId);
    lineupCache[eventId] = { lineup: tmpl.lineup_json, event, availableCount: tmpl.lineup_json.length };
    displayLineup(tmpl.lineup_json);
    if (event) displayLineupHeader(event, tmpl.lineup_json.length);
    _showLineupButtons(true);
    closeModal('load-template-modal');
}

async function deleteTemplate(tmplId) {
    if (!confirm('Delete this template?')) return;
    await fetch(`/api/lineup-templates/${tmplId}/`, {
        method: 'DELETE',
        headers: { 'X-CSRFToken': getCookie('csrftoken') },
    });
    showLoadTemplateModal();
}

function showEditEventModal(eventId) {
    const ev = events.find(e => e.id === eventId);
    if (!ev) return;
    document.getElementById('edit-event-id').value   = ev.id;
    document.getElementById('edit-event-name').value = ev.name;
    document.getElementById('edit-event-type').value = ev.type;
    document.getElementById('edit-event-date').value = ev.date;
    document.getElementById('edit-event-time').value = ev.time ? ev.time.slice(0,5) : '';
    document.getElementById('edit-event-location').value = ev.location || '';
    document.getElementById('edit-event-notes').value    = ev.notes    || '';
    document.getElementById('edit-event-error').style.display = 'none';
    openModal('edit-event-modal');
}

async function submitEditEvent(e) {
    e.preventDefault();
    const errEl = document.getElementById('edit-event-error');
    errEl.style.display = 'none';
    const id   = document.getElementById('edit-event-id').value;
    const date = document.getElementById('edit-event-date').value;
    const time = document.getElementById('edit-event-time').value;

    // Past-date check
    const today = new Date(); today.setHours(0,0,0,0);
    if (new Date(date + 'T00:00:00') < today) {
        errEl.textContent = 'Cannot set event to a past date.';
        errEl.style.display = 'block';
        return;
    }

    // Time conflict check (exclude current event)
    const toHHMM = t => t ? t.slice(0,5) : '';
    const conflict = events.find(ev => ev.id !== +id && ev.date === date && toHHMM(ev.time) === toHHMM(time));
    if (conflict) {
        errEl.textContent = `Time conflict with "${conflict.name}" at ${toHHMM(conflict.time)}.`;
        errEl.style.display = 'block';
        return;
    }

    const payload = {
        name:     document.getElementById('edit-event-name').value.trim(),
        type:     document.getElementById('edit-event-type').value,
        date,
        time,
        location: document.getElementById('edit-event-location').value.trim(),
        notes:    document.getElementById('edit-event-notes').value.trim(),
    };

    const resp = await fetch(`/api/events/${id}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
        body: JSON.stringify(payload),
    });
    if (!resp.ok) {
        errEl.textContent = 'Failed to update event.';
        errEl.style.display = 'block';
        return;
    }
    const updated = await resp.json();
    const idx = events.findIndex(ev => ev.id === +id);
    if (idx !== -1) events[idx] = updated;
    closeModal('edit-event-modal');
    loadEvents();
    updateDashboard();
}

// ==================== ATTENDANCE MARKING (SCRUM-33) ====================
let _attEventId = null;

async function showAttendanceModal(eventId) {
    _attEventId = eventId;
    const ev = events.find(e => e.id === eventId);
    document.getElementById('att-event-name').textContent = ev ? ev.name : '';
    renderAttendanceList();
    openModal('attendance-modal');
}

function renderAttendanceList() {
    const el = document.getElementById('attendance-player-list');
    if (!players.length) { el.innerHTML = '<p>No players.</p>'; return; }
    el.innerHTML = players.map(p => {
        const key = `${p.id}_${_attEventId}`;
        const present = availability[key] !== false;
        return `
        <div class="att-row">
            <span>${p.name} <small style="color:#888">(${p.position})</small></span>
            <label class="att-toggle">
                <input type="checkbox" ${present ? 'checked' : ''}
                    onchange="setAttendance(${p.id}, this.checked)">
                <span class="att-label">${present ? 'Present' : 'Absent'}</span>
            </label>
        </div>`;
    }).join('');
}

async function setAttendance(playerId, present) {
    const key = `${playerId}_${_attEventId}`;
    availability[key] = present;
    // Persist via availability API
    const existing = await fetch(`/api/availability/?player=${playerId}&event=${_attEventId}`).then(r => r.json());
    const headers = { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') };
    if (existing.length > 0) {
        await fetch(`/api/availability/${existing[0].id}/`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ available: present }),
        });
    } else {
        await fetch('/api/availability/', {
            method: 'POST',
            headers,
            body: JSON.stringify({ player: playerId, event: _attEventId, available: present }),
        });
    }
    renderAttendanceList();
    // Update player attendance float as rolling average approximation
    const playerAvailKeys = Object.keys(availability).filter(k => k.startsWith(`${playerId}_`));
    const presentCount = playerAvailKeys.filter(k => availability[k] !== false).length;
    const pIdx = players.findIndex(p => p.id === playerId);
    if (pIdx !== -1) players[pIdx].attendance = presentCount / playerAvailKeys.length;
}

async function markAllAttendance(present) {
    for (const p of players) {
        await setAttendance(p.id, present);
    }
}

// ==================== ANALYTICS ====================
let _chartInstances = {}; // track Chart.js instances to destroy before re-render

function _destroyChart(id) {
    if (_chartInstances[id]) { _chartInstances[id].destroy(); delete _chartInstances[id]; }
}

function loadAnalytics() {
    displayAttendanceChart();
    displayPositionChart();
    displayPerformanceChart();
    displaySkillsChart();
    displayClubSummary();
}

function displayAttendanceChart() {
    _destroyChart('attendance');
    const canvas = document.getElementById('attendanceCanvas');
    if (!canvas) return;
    const top = [...players].sort((a, b) => b.attendance - a.attendance).slice(0, 8);
    _chartInstances['attendance'] = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: top.map(p => p.name.split(' ')[0]),
            datasets: [{
                label: 'Attendance %',
                data: top.map(p => +(p.attendance * 100).toFixed(1)),
                backgroundColor: '#2980b9',
                borderRadius: 4,
            }],
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } },
            scales: {
                y: { min: 0, max: 100, ticks: { callback: v => v + '%' } },
            },
        },
    });
}

function displayPositionChart() {
    _destroyChart('position');
    const canvas = document.getElementById('positionCanvas');
    if (!canvas) return;
    const positions = ['Setter', 'Libero', 'Middle Blocker', 'Outside Hitter', 'Opposite', 'Defensive Specialist'];
    const counts = positions.map(pos => players.filter(p => p.position === pos).length);
    _chartInstances['position'] = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels: positions,
            datasets: [{
                data: counts,
                backgroundColor: ['#2980b9','#e74c3c','#2ecc71','#f39c12','#9b59b6','#1abc9c'],
            }],
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
        },
    });
}

function displayPerformanceChart() {
    _destroyChart('performance');
    const canvas = document.getElementById('performanceCanvas');
    if (!canvas) return;
    const top = [...players].sort((a, b) => b.performance - a.performance).slice(0, 8);
    _chartInstances['performance'] = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: top.map(p => p.name.split(' ')[0]),
            datasets: [{
                label: 'Performance',
                data: top.map(p => p.performance),
                backgroundColor: '#2ecc71',
                borderRadius: 4,
            }],
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } },
            scales: {
                y: { min: 0, max: 100 },
            },
        },
    });
}

function displaySkillsChart() {
    _destroyChart('skills');
    const canvas = document.getElementById('skillsCanvas');
    if (!canvas || players.length === 0) return;
    const avg = field => +(players.reduce((s, p) => s + (p.skills[field] || 0), 0) / players.length).toFixed(1);
    _chartInstances['skills'] = new Chart(canvas, {
        type: 'radar',
        data: {
            labels: ['Serving', 'Passing', 'Setting', 'Blocking', 'Attacking'],
            datasets: [{
                label: 'Team Average',
                data: [avg('serving'), avg('passing'), avg('setting'), avg('blocking'), avg('attacking')],
                backgroundColor: 'rgba(41,128,185,0.2)',
                borderColor: '#2980b9',
                pointBackgroundColor: '#2980b9',
            }],
        },
        options: {
            responsive: true,
            scales: { r: { min: 0, max: 100, ticks: { stepSize: 20 } } },
        },
    });
}

function displayClubSummary() {
    const el = document.getElementById('growth-metrics');
    if (!el) return;
    const n = players.length || 1;
    const avgPerf = (players.reduce((s, p) => s + p.performance, 0) / n).toFixed(1);
    const avgAtt  = (players.reduce((s, p) => s + p.attendance, 0) / n * 100).toFixed(0);
    const today   = new Date(); today.setHours(0,0,0,0);
    const upcoming = events.filter(e => new Date(e.date + 'T00:00:00') >= today).length;
    el.innerHTML = `
        <div class="summary-stat"><span class="summary-val">${players.length}</span><span class="summary-lbl">Total Players</span></div>
        <div class="summary-stat"><span class="summary-val">${events.length}</span><span class="summary-lbl">Total Events</span></div>
        <div class="summary-stat"><span class="summary-val">${upcoming}</span><span class="summary-lbl">Upcoming Events</span></div>
        <div class="summary-stat"><span class="summary-val">${avgPerf}</span><span class="summary-lbl">Avg Performance</span></div>
        <div class="summary-stat"><span class="summary-val">${avgAtt}%</span><span class="summary-lbl">Avg Attendance</span></div>
    `;
}

// ==================== COMMUNICATION ====================
let activeChatUserId   = null;  // user id of the open conversation
let chatPollInterval   = null;  // setInterval handle for polling
let allUsers           = [];    // cached list of all other users

async function loadCommunicationPage() {
    allUsers = await fetch('/api/users/').then(r => r.json());
    await refreshConversationList();
}

async function refreshConversationList() {
    const convos = await fetch('/api/messages/').then(r => r.json());
    const list   = document.getElementById('conversations-list');

    if (convos.length === 0) {
        list.innerHTML = '<p class="empty-state">No conversations yet</p>';
        return;
    }
    list.innerHTML = convos.map(c => `
        <div class="conversation-item ${activeChatUserId === c.user_id ? 'active' : ''}"
             onclick="openChat(${c.user_id}, '${escapeHtml(c.username)}', '${c.role}')">
            <div class="conv-avatar role-${c.role}">${c.username.charAt(0).toUpperCase()}</div>
            <div class="conv-info">
                <div class="conv-name">${escapeHtml(c.username)} <span class="conv-role-badge role-${c.role}">${capitalize(c.role)}</span></div>
                <div class="conv-preview">${escapeHtml(c.last_message)}</div>
            </div>
        </div>
    `).join('');
}

async function showNewMessageModal() {
    // Always fetch fresh so it works even if loadCommunicationPage hasn't run yet
    allUsers = await fetch('/api/users/').then(r => r.json());
    const picker = document.getElementById('user-picker');
    if (allUsers.length === 0) {
        picker.innerHTML = '<p class="empty-state">No other users registered yet.</p>';
    } else {
        picker.innerHTML = allUsers.map(u => `
            <div class="user-pick-item" onclick="openChat(${u.id}, '${escapeHtml(u.username)}', '${u.role}'); closeUserPicker();">
                <div class="conv-avatar role-${u.role}">${u.username.charAt(0).toUpperCase()}</div>
                <div class="conv-info">
                    <div class="conv-name">${escapeHtml(u.username)}</div>
                    <div class="conv-preview">${capitalize(u.role)}</div>
                </div>
            </div>
        `).join('');
    }
    document.getElementById('user-picker-overlay').style.display = 'flex';
}

function closeUserPicker() {
    document.getElementById('user-picker-overlay').style.display = 'none';
}

async function openChat(userId, username, role) {
    activeChatUserId = userId;

    // Update header
    document.getElementById('chat-header-name').textContent   = username;
    document.getElementById('chat-header-role').textContent   = capitalize(role);
    document.getElementById('chat-header-role').className     = `chat-header-role role-${role}`;
    document.getElementById('chat-header-avatar').textContent = username.charAt(0).toUpperCase();
    document.getElementById('chat-header-avatar').className   = `chat-header-avatar role-${role}`;
    document.getElementById('chat-header').style.display      = 'flex';

    // Enable input
    const input  = document.getElementById('message-input');
    const sendBtn = document.getElementById('send-btn');
    input.disabled  = false;
    sendBtn.disabled = false;
    input.placeholder = `Message ${username}...`;
    input.focus();

    // Load thread
    await loadThread();

    // Highlight conversation in sidebar
    await refreshConversationList();

    // Start polling every 3 seconds
    if (chatPollInterval) clearInterval(chatPollInterval);
    chatPollInterval = setInterval(loadThread, 3000);
}

async function loadThread() {
    if (!activeChatUserId) return;
    const msgs = await fetch(`/api/messages/thread/${activeChatUserId}/`).then(r => r.json());
    const box  = document.getElementById('chat-messages');

    if (msgs.length === 0) {
        box.innerHTML = '<p class="empty-state">No messages yet. Say hello!</p>';
        return;
    }

    // Only re-render if count changed (avoids scroll-jump on every poll)
    const prev = box.querySelectorAll('.chat-bubble').length;
    if (prev === msgs.length) return;
    // Notify on new incoming messages
    if (prev > 0 && msgs.length > prev) {
        const newMsgs = msgs.slice(prev);
        newMsgs.forEach(m => {
            if (m.sender_id !== currentUser.id) addNotif('message', `New message from ${m.sender_username}`);
        });
    }

    box.innerHTML = msgs.map(m => {
        const mine = m.sender_id === currentUser.id;
        const time = new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        return `
            <div class="chat-bubble-row ${mine ? 'mine' : 'theirs'}">
                ${!mine ? `<div class="bubble-avatar">${m.sender_username.charAt(0).toUpperCase()}</div>` : ''}
                <div class="chat-bubble ${mine ? 'sent' : 'received'}">
                    <div class="bubble-text">${escapeHtml(m.content)}</div>
                    <div class="bubble-time">${time}</div>
                </div>
            </div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ==================== GROUP CHAT ====================
let activeGroupId     = null;
let groupPollInterval = null;

function switchMsgTab(tab) {
    document.getElementById('dms-panel').style.display    = tab === 'dms'    ? '' : 'none';
    document.getElementById('groups-panel').style.display = tab === 'groups' ? '' : 'none';
    document.getElementById('tab-dms').classList.toggle('active',    tab === 'dms');
    document.getElementById('tab-groups').classList.toggle('active', tab === 'groups');

    // Stop previous polling when switching tabs
    if (tab === 'dms' && groupPollInterval) {
        clearInterval(groupPollInterval); groupPollInterval = null;
        activeGroupId = null;
    }
    if (tab === 'groups') {
        if (chatPollInterval) { clearInterval(chatPollInterval); chatPollInterval = null; }
        activeChatUserId = null;
        loadGroupList();
    }
}

async function loadGroupList() {
    const groups = await fetch('/api/groups/').then(r => r.json());
    const list   = document.getElementById('groups-list');
    if (groups.length === 0) {
        list.innerHTML = '<p class="empty-state">No group chats yet</p>';
        return;
    }
    list.innerHTML = groups.map(g => `
        <div class="conversation-item ${activeGroupId === g.id ? 'active' : ''}"
             onclick="openGroupChat(${g.id}, '${escapeHtml(g.name)}')">
            <div class="conv-avatar group-avatar">#</div>
            <div class="conv-info">
                <div class="conv-name">${escapeHtml(g.name)}
                    ${g.is_owner ? '<span class="group-owner-badge">owner</span>' : ''}
                </div>
                <div class="conv-preview">${g.member_count} member${g.member_count !== 1 ? 's' : ''}</div>
            </div>
            ${g.is_owner ? `<button class="group-delete-btn" onclick="event.stopPropagation(); deleteGroup(${g.id})" title="Delete group">&times;</button>` : ''}
        </div>
    `).join('');
}

async function openGroupChat(groupId, groupName) {
    activeGroupId    = groupId;
    activeChatUserId = null;

    document.getElementById('chat-header-name').textContent   = groupName;
    document.getElementById('chat-header-role').textContent   = 'Group';
    document.getElementById('chat-header-role').className     = 'chat-header-role group-role';
    document.getElementById('chat-header-avatar').textContent = '#';
    document.getElementById('chat-header-avatar').className   = 'chat-header-avatar group-avatar';
    document.getElementById('chat-header').style.display      = 'flex';

    const input   = document.getElementById('message-input');
    const sendBtn = document.getElementById('send-btn');
    input.disabled   = false;
    sendBtn.disabled = false;
    input.placeholder = `Message ${groupName}...`;
    input.focus();

    await loadGroupThread();
    await loadGroupList();

    if (groupPollInterval) clearInterval(groupPollInterval);
    groupPollInterval = setInterval(loadGroupThread, 3000);
}

async function loadGroupThread() {
    if (!activeGroupId) return;
    const msgs = await fetch(`/api/groups/${activeGroupId}/messages/`).then(r => r.json());
    const box  = document.getElementById('chat-messages');

    if (msgs.length === 0) {
        box.innerHTML = '<p class="empty-state">No messages yet. Start the conversation!</p>';
        return;
    }
    const prev = box.querySelectorAll('.chat-bubble').length;
    if (prev === msgs.length) return;

    // Notify for new incoming group messages (not on first render)
    if (prev > 0 && msgs.length > prev) {
        msgs.slice(prev).forEach(m => {
            if (m.sender_id !== currentUser.id) {
                addNotif('message', `New message from ${m.sender_username} in group`);
            }
        });
    }

    box.innerHTML = msgs.map(m => {
        const mine = m.sender_id === currentUser.id;
        const time = new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        return `
            <div class="chat-bubble-row ${mine ? 'mine' : 'theirs'}">
                ${!mine ? `<div class="bubble-avatar">${m.sender_username.charAt(0).toUpperCase()}</div>` : ''}
                <div class="chat-bubble ${mine ? 'sent' : 'received'}">
                    ${!mine ? `<div class="bubble-sender">${escapeHtml(m.sender_username)}</div>` : ''}
                    <div class="bubble-text">${escapeHtml(m.content)}</div>
                    <div class="bubble-time">${time}</div>
                </div>
            </div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
}

async function sendMessage() {
    const input = document.getElementById('message-input');
    const text  = input.value.trim();
    if (!text) return;
    input.value = '';

    if (activeGroupId) {
        await fetch(`/api/groups/${activeGroupId}/messages/send/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
            body: JSON.stringify({ content: text }),
        });
        await loadGroupThread();
        return;
    }

    if (!activeChatUserId) return;
    await fetch('/api/messages/send/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
        body: JSON.stringify({ recipient_id: activeChatUserId, content: text }),
    });
    await loadThread();
    await refreshConversationList();
}

async function showNewGroupModal() {
    const errEl = document.getElementById('create-group-error');
    errEl.style.display = 'none';
    document.getElementById('group-name-input').value = '';

    const users = await fetch('/api/users/').then(r => r.json());
    const picker = document.getElementById('group-member-picker');
    if (users.length === 0) {
        picker.innerHTML = '<p class="empty-state">No other users registered.</p>';
    } else {
        picker.innerHTML = users.map(u => `
            <label class="member-check-item">
                <input type="checkbox" value="${u.id}" class="group-member-cb">
                <div class="conv-avatar role-${u.role}">${u.username.charAt(0).toUpperCase()}</div>
                <span>${escapeHtml(u.username)} <small>(${capitalize(u.role)})</small></span>
            </label>
        `).join('');
    }
    openModal('create-group-modal');
}

async function createGroup() {
    const errEl = document.getElementById('create-group-error');
    errEl.style.display = 'none';
    const name = document.getElementById('group-name-input').value.trim();
    if (!name) {
        errEl.textContent = 'Please enter a group name.';
        errEl.style.display = 'block';
        return;
    }
    const checked = [...document.querySelectorAll('.group-member-cb:checked')].map(cb => parseInt(cb.value));
    const resp = await fetch('/api/groups/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
        body: JSON.stringify({ name, member_ids: checked }),
    });
    if (!resp.ok) {
        const data = await resp.json();
        errEl.textContent = data.error || 'Failed to create group.';
        errEl.style.display = 'block';
        return;
    }
    closeModal('create-group-modal');
    switchMsgTab('groups');
}

async function deleteGroup(groupId) {
    if (!confirm('Delete this group chat? This cannot be undone.')) return;
    await fetch(`/api/groups/${groupId}/`, {
        method: 'DELETE',
        headers: { 'X-CSRFToken': getCookie('csrftoken') },
    });
    if (activeGroupId === groupId) {
        activeGroupId = null;
        if (groupPollInterval) { clearInterval(groupPollInterval); groupPollInterval = null; }
        document.getElementById('chat-header').style.display = 'none';
        document.getElementById('chat-messages').innerHTML = '<p class="empty-state">Select a conversation or start a new one</p>';
        document.getElementById('message-input').disabled  = true;
        document.getElementById('send-btn').disabled       = true;
    }
    await loadGroupList();
}

// ==================== PLAYER DEVELOPMENT ====================
function updateDevPlayerSelect() {
    const select = document.getElementById('dev-player-select');
    select.innerHTML = '<option value="">Select a player...</option>' +
        players.map(player => `
            <option value="${player.id}">${player.name} - ${player.position}</option>
        `).join('');
}

function loadPlayerDevelopment() {
    const playerId = parseInt(document.getElementById('dev-player-select').value);
    const contentDiv = document.getElementById('development-content');

    if (!playerId) {
        contentDiv.innerHTML = '<p class="empty-state">Select a player to view their development progress</p>';
        return;
    }

    const player = players.find(p => p.id === playerId);

    if (!player) return;

    contentDiv.innerHTML = `
        <div class="skills-assessment">
            <h2>${player.name} - Development Profile</h2>

            <div style="margin: 20px 0;">
                <h3>Overall Performance</h3>
                <div class="skill-item">
                    <div class="skill-name">
                        <span>Overall Rating</span>
                        <span>${player.performance}/100</span>
                    </div>
                    <div class="skill-bar">
                        <div class="skill-progress" style="width: ${player.performance}%"></div>
                    </div>
                </div>
            </div>

            <div style="margin: 20px 0;">
                <h3>Skills Assessment</h3>
                ${Object.entries(player.skills || {}).map(([skill, value]) => `
                    <div class="skill-item">
                        <div class="skill-name">
                            <span>${skill.charAt(0).toUpperCase() + skill.slice(1)}</span>
                            <span>${value}/100</span>
                        </div>
                        <div class="skill-bar">
                            <div class="skill-progress" style="width: ${value}%"></div>
                        </div>
                    </div>
                `).join('')}
            </div>

            <div style="margin: 20px 0;">
                <h3>Attendance & Engagement</h3>
                <div class="skill-item">
                    <div class="skill-name">
                        <span>Attendance Rate</span>
                        <span>${(player.attendance * 100).toFixed(0)}%</span>
                    </div>
                    <div class="skill-bar">
                        <div class="skill-progress" style="width: ${player.attendance * 100}%"></div>
                    </div>
                </div>
            </div>

            <div style="margin: 20px 0;">
                <h3>Player Information</h3>
                <div style="background: #f9f9f9; padding: 15px; border-radius: 8px;">
                    <p><strong>Position:</strong> ${player.position}</p>
                    <p><strong>Skill Level:</strong> ${player.skillLevel}</p>
                    <p><strong>Age:</strong> ${player.age}</p>
                    <p><strong>Email:</strong> ${player.email || 'N/A'}</p>
                    <p><strong>Phone:</strong> ${player.phone || 'N/A'}</p>
                    <p><strong>Emergency Contact:</strong> ${player.emergencyName || 'N/A'} ${player.emergencyPhone ? `(${player.emergencyPhone})` : ''}</p>
                </div>
            </div>
        </div>
    `;
}

// ==================== UTILITY FUNCTIONS ====================
function formatDate(dateString) {
    const date = new Date(dateString);
    const options = { month: 'short', day: 'numeric', year: 'numeric' };
    return date.toLocaleDateString('en-US', options);
}

// Close modal when clicking outside
window.onclick = function(event) {
    if (event.target.classList.contains('modal')) {
        event.target.classList.remove('show');
    }
}
