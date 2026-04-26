// Volleyball Club Management System - Main JavaScript

// ==================== DATA STORAGE ====================
let players = JSON.parse(localStorage.getItem('vball_players')) || [];
let events = JSON.parse(localStorage.getItem('vball_events')) || [];
let messages = JSON.parse(localStorage.getItem('vball_messages')) || [];
let availability = JSON.parse(localStorage.getItem('vball_availability')) || {};

// Initialize with sample data if empty
if (players.length === 0) {
    initializeSampleData();
}

function initializeSampleData() {
    players = [
        {
            id: 1,
            name: "Adam Johnson",
            age: 22,
            position: "Setter",
            skillLevel: "Advanced",
            email: "adam.j@email.com",
            phone: "555-0101",
            emergencyName: "Sarah Johnson",
            emergencyPhone: "555-0102",
            attendance: 0.92,
            performance: 85,
            skills: { serving: 85, passing: 80, setting: 95, blocking: 70, attacking: 75 }
        },
        {
            id: 2,
            name: "Sarah Williams",
            age: 20,
            position: "Libero",
            skillLevel: "Elite",
            email: "sarah.w@email.com",
            phone: "555-0201",
            emergencyName: "Mike Williams",
            emergencyPhone: "555-0202",
            attendance: 0.95,
            performance: 90,
            skills: { serving: 80, passing: 95, setting: 70, blocking: 60, attacking: 65 }
        },
        {
            id: 3,
            name: "Karim Zarzour",
            age: 19,
            position: "Middle Blocker",
            skillLevel: "Advanced",
            email: "karim.z@email.com",
            phone: "555-0301",
            emergencyName: "Rana Zarzour",
            emergencyPhone: "555-0302",
            attendance: 0.88,
            performance: 82,
            skills: { serving: 75, passing: 70, setting: 60, blocking: 90, attacking: 85 }
        },
        {
            id: 4,
            name: "Lina Hassan",
            age: 21,
            position: "Outside Hitter",
            skillLevel: "Advanced",
            email: "lina.h@email.com",
            phone: "555-0401",
            emergencyName: "Omar Hassan",
            emergencyPhone: "555-0402",
            attendance: 0.90,
            performance: 87,
            skills: { serving: 85, passing: 80, setting: 70, blocking: 75, attacking: 92 }
        },
        {
            id: 5,
            name: "Omar Khalil",
            age: 23,
            position: "Opposite",
            skillLevel: "Elite",
            email: "omar.k@email.com",
            phone: "555-0501",
            emergencyName: "Fatima Khalil",
            emergencyPhone: "555-0502",
            attendance: 0.87,
            performance: 88,
            skills: { serving: 88, passing: 75, setting: 65, blocking: 85, attacking: 95 }
        },
        {
            id: 6,
            name: "Rana Mansour",
            age: 20,
            position: "Middle Blocker",
            skillLevel: "Intermediate",
            email: "rana.m@email.com",
            phone: "555-0601",
            emergencyName: "Ali Mansour",
            emergencyPhone: "555-0602",
            attendance: 0.85,
            performance: 78,
            skills: { serving: 70, passing: 72, setting: 60, blocking: 88, attacking: 80 }
        },
        {
            id: 7,
            name: "Fadel Saleh",
            age: 22,
            position: "Outside Hitter",
            skillLevel: "Advanced",
            email: "fadel.s@email.com",
            phone: "555-0701",
            emergencyName: "Layla Saleh",
            emergencyPhone: "555-0702",
            attendance: 0.93,
            performance: 86,
            skills: { serving: 82, passing: 84, setting: 68, blocking: 78, attacking: 90 }
        },
        {
            id: 8,
            name: "Jad Eido",
            age: 21,
            position: "Defensive Specialist",
            skillLevel: "Advanced",
            email: "jad.e@email.com",
            phone: "555-0801",
            emergencyName: "Rima Eido",
            emergencyPhone: "555-0802",
            attendance: 0.91,
            performance: 84,
            skills: { serving: 78, passing: 92, setting: 72, blocking: 65, attacking: 70 }
        }
    ];

    events = [
        {
            id: 1,
            name: "Championship Match vs. Hawks",
            type: "Match",
            date: "2026-02-20",
            time: "18:00",
            location: "Main Arena",
            notes: "Final match of the season"
        },
        {
            id: 2,
            name: "Weekly Team Training",
            type: "Training",
            date: "2026-02-17",
            time: "16:00",
            location: "Training Hall",
            notes: "Focus on blocking techniques"
        },
        {
            id: 3,
            name: "Regional Tournament",
            type: "Tournament",
            date: "2026-02-25",
            time: "09:00",
            location: "Sports Complex",
            notes: "All day event - bring snacks"
        }
    ];

    // Initialize availability for all players (all available by default)
    players.forEach(player => {
        events.forEach(event => {
            const key = `${player.id}_${event.id}`;
            availability[key] = true;
        });
    });

    saveData();
}

function saveData() {
    localStorage.setItem('vball_players', JSON.stringify(players));
    localStorage.setItem('vball_events', JSON.stringify(events));
    localStorage.setItem('vball_messages', JSON.stringify(messages));
    localStorage.setItem('vball_availability', JSON.stringify(availability));
}

// ==================== NAVIGATION ====================
document.addEventListener('DOMContentLoaded', function() {
    // Navigation click handlers
    const navLinks = document.querySelectorAll('.nav-link');
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            const pageName = this.getAttribute('data-page');
            navigateToPage(pageName);
        });
    });

    // Initialize the dashboard
    updateDashboard();
    loadPlayers();
    loadEvents();
    loadAnalytics();
    updateLineupEventSelect();
    updateDevPlayerSelect();

    // Search functionality
    const searchInput = document.getElementById('player-search');
    if (searchInput) {
        searchInput.addEventListener('input', filterPlayers);
    }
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
    } else if (pageName === 'lineup') {
        updateLineupEventSelect();
    }
}

// ==================== DASHBOARD ====================
function updateDashboard() {
    // Update stats
    document.getElementById('total-players').textContent = players.length;
    document.getElementById('upcoming-events').textContent = events.length;
    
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

    // Display upcoming events
    const dashboardEvents = document.getElementById('dashboard-events');
    if (events.length > 0) {
        dashboardEvents.innerHTML = events.slice(0, 3).map(event => `
            <div class="event-card">
                <div class="event-header">
                    <h3>${event.name}</h3>
                    <span class="event-type ${event.type.toLowerCase()}">${event.type}</span>
                </div>
                <div class="event-info">
                    📅 ${formatDate(event.date)} at ${event.time}<br>
                    📍 ${event.location}
                </div>
            </div>
        `).join('');
    } else {
        dashboardEvents.innerHTML = '<p class="empty-state">No upcoming events</p>';
    }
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
                <button class="btn btn-danger" onclick="deletePlayer(${player.id})">Delete</button>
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
    document.getElementById('add-player-modal').classList.add('show');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('show');
}

function addPlayer(event) {
    event.preventDefault();
    const form = event.target;
    const formData = new FormData(form);
    
    const newPlayer = {
        id: Date.now(),
        name: formData.get('name'),
        age: parseInt(formData.get('age')),
        position: formData.get('position'),
        skillLevel: formData.get('skillLevel'),
        email: formData.get('email'),
        phone: formData.get('phone'),
        emergencyName: formData.get('emergencyName'),
        emergencyPhone: formData.get('emergencyPhone'),
        attendance: 0.85,
        performance: 75,
        skills: {
            serving: 70,
            passing: 70,
            setting: 70,
            blocking: 70,
            attacking: 70
        }
    };

    players.push(newPlayer);
    saveData();
    
    form.reset();
    closeModal('add-player-modal');
    loadPlayers();
    updateDashboard();
    updateLineupEventSelect();
    updateDevPlayerSelect();
}

function deletePlayer(playerId) {
    if (confirm('Are you sure you want to delete this player?')) {
        players = players.filter(p => p.id !== playerId);
        saveData();
        loadPlayers();
        updateDashboard();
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

    // Generate optimal lineup using AI-like algorithm
    const lineup = generateOptimalLineup(availablePlayers);
    
    // Display the lineup
    displayLineup(lineup);
    
    // Generate rotation suggestions
    generateRotationSuggestions(lineup);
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

function generateOptimalLineup(availablePlayers) {
    const lineup = {
        starting: {},
        bench: []
    };

    // Sort players by performance and skill level
    const sortedPlayers = [...availablePlayers].sort((a, b) => {
        const scoreA = a.performance * 0.7 + getSkillScore(a) * 0.3;
        const scoreB = b.performance * 0.7 + getSkillScore(b) * 0.3;
        return scoreB - scoreA;
    });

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
                position: position
            };
        }
    });

    // Remaining players go to bench
    lineup.bench = sortedPlayers.filter(p => !lineup.starting[p.id]);

    return lineup;
}

function getSkillScore(player) {
    if (!player.skills) return 70;
    const skills = Object.values(player.skills);
    return skills.reduce((sum, val) => sum + val, 0) / skills.length;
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
    let slotIndex = 0;
    const positions = ['Setter', 'Libero', 'Middle Blocker', 'Middle Blocker', 'Outside Hitter', 'Outside Hitter', 'Opposite'];
    const assignedPositions = {};
    
    Object.values(lineup.starting).forEach(assignment => {
        const position = assignment.position;
        if (!assignedPositions[position]) {
            assignedPositions[position] = [];
        }
        assignedPositions[position].push(assignment.player);
    });

    positionSlots.forEach((slot, index) => {
        const position = positions[index];
        const positionCount = assignedPositions[position]?.length || 0;
        const slotNumber = positions.slice(0, index + 1).filter(p => p === position).length - 1;
        
        if (assignedPositions[position] && assignedPositions[position][slotNumber]) {
            const player = assignedPositions[position][slotNumber];
            const playerSlot = slot.querySelector('.player-slot');
            playerSlot.classList.remove('empty');
            playerSlot.classList.add('filled');
            playerSlot.innerHTML = `
                <strong>${player.name}</strong><br>
                <small>Performance: ${player.performance}/100</small>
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

function generateRotationSuggestions(lineup) {
    const rotationDiv = document.getElementById('rotation-planner');
    
    if (Object.keys(lineup.starting).length === 0) {
        rotationDiv.innerHTML = '<p class="info-text">Generate a lineup first to see rotation suggestions</p>';
        return;
    }

    const suggestions = [
        {
            title: 'First Set Rotation',
            description: 'Maintain starting lineup to build chemistry and momentum'
        },
        {
            title: 'Mid-Game Substitutions',
            description: 'Consider rotating in bench players at 15-point mark to maintain energy levels'
        },
        {
            title: 'Playing Time Equity',
            description: 'Ensure all players get at least 40% playing time for fair distribution'
        }
    ];

    if (lineup.bench.length > 0) {
        suggestions.push({
            title: 'Strategic Bench Utilization',
            description: `Available substitutes: ${lineup.bench.map(p => p.name).join(', ')}`
        });
    }

    rotationDiv.innerHTML = suggestions.map(suggestion => `
        <div class="rotation-suggestion">
            <h4>${suggestion.title}</h4>
            <p>${suggestion.description}</p>
        </div>
    `).join('');
}

// ==================== SCHEDULE & EVENTS ====================
function loadEvents() {
    const eventsList = document.getElementById('events-list');
    
    if (events.length === 0) {
        eventsList.innerHTML = '<p class="empty-state">No events scheduled</p>';
        return;
    }

    // Sort events by date
    const sortedEvents = [...events].sort((a, b) => new Date(a.date) - new Date(b.date));

    eventsList.innerHTML = sortedEvents.map(event => `
        <div class="event-card">
            <div class="event-header">
                <div>
                    <h3>${event.name}</h3>
                    <div class="event-info">
                        📅 ${formatDate(event.date)} at ${event.time}<br>
                        📍 ${event.location}
                        ${event.notes ? `<br>📝 ${event.notes}` : ''}
                    </div>
                </div>
                <span class="event-type ${event.type.toLowerCase()}">${event.type}</span>
            </div>
            <div style="margin-top: 15px;">
                <button class="btn btn-primary" onclick="viewEventLineup(${event.id})">View Lineup</button>
                <button class="btn btn-danger" onclick="deleteEvent(${event.id})">Delete</button>
            </div>
        </div>
    `).join('');
}

function showAddEventModal() {
    document.getElementById('add-event-modal').classList.add('show');
}

function addEvent(event) {
    event.preventDefault();
    const form = event.target;
    const formData = new FormData(form);
    
    const newEvent = {
        id: Date.now(),
        name: formData.get('name'),
        type: formData.get('type'),
        date: formData.get('date'),
        time: formData.get('time'),
        location: formData.get('location'),
        notes: formData.get('notes')
    };

    events.push(newEvent);
    
    // Initialize availability for all players for this event
    players.forEach(player => {
        const key = `${player.id}_${newEvent.id}`;
        availability[key] = true;
    });

    saveData();
    
    form.reset();
    closeModal('add-event-modal');
    loadEvents();
    updateDashboard();
    updateLineupEventSelect();
}

function deleteEvent(eventId) {
    if (confirm('Are you sure you want to delete this event?')) {
        events = events.filter(e => e.id !== eventId);
        saveData();
        loadEvents();
        updateDashboard();
    }
}

function viewEventLineup(eventId) {
    navigateToPage('lineup');
    document.getElementById('lineup-event-select').value = eventId;
    generateLineup();
}

// ==================== ANALYTICS ====================
function loadAnalytics() {
    // Attendance Statistics
    displayAttendanceChart();
    
    // Position Coverage
    displayPositionCoverage();
    
    // Performance Trends
    displayPerformanceTrends();
    
    // Growth Metrics
    displayGrowthMetrics();
}

function displayAttendanceChart() {
    const canvas = document.getElementById('attendanceCanvas');
    const ctx = canvas.getContext('2d');
    
    // Simple bar chart representation
    canvas.width = canvas.offsetWidth;
    canvas.height = 250;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#2980b9';
    ctx.font = '14px Arial';
    
    const topPlayers = players.slice(0, 5);
    const barWidth = canvas.width / (topPlayers.length * 2);
    const maxHeight = canvas.height - 40;
    
    topPlayers.forEach((player, index) => {
        const x = (index * 2 + 0.5) * barWidth;
        const height = player.attendance * maxHeight;
        const y = canvas.height - height - 20;
        
        ctx.fillStyle = '#2980b9';
        ctx.fillRect(x, y, barWidth * 0.8, height);
        
        ctx.fillStyle = '#2c3e50';
        ctx.fillText(`${(player.attendance * 100).toFixed(0)}%`, x, y - 5);
        
        ctx.save();
        ctx.translate(x + barWidth * 0.4, canvas.height - 5);
        ctx.rotate(-Math.PI / 4);
        ctx.fillText(player.name.split(' ')[0], 0, 0);
        ctx.restore();
    });
}

function displayPositionCoverage() {
    const coverageDiv = document.getElementById('position-coverage');
    const positions = ['Setter', 'Libero', 'Middle Blocker', 'Outside Hitter', 'Opposite', 'Defensive Specialist'];
    
    const coverage = positions.map(position => {
        const count = players.filter(p => p.position === position).length;
        const ideal = position === 'Middle Blocker' || position === 'Outside Hitter' ? 3 : 2;
        const percentage = Math.min((count / ideal) * 100, 100);
        
        return { position, count, percentage };
    });

    coverageDiv.innerHTML = coverage.map(item => `
        <div class="coverage-item">
            <strong>${item.position}</strong>
            <div class="coverage-bar">
                <div class="coverage-fill" style="width: ${item.percentage}%"></div>
            </div>
            <span>${item.count} players</span>
        </div>
    `).join('');
}

function displayPerformanceTrends() {
    const trendsDiv = document.getElementById('performance-trends');
    
    const topPerformers = [...players]
        .sort((a, b) => b.performance - a.performance)
        .slice(0, 5);

    trendsDiv.innerHTML = topPerformers.map((player, index) => `
        <div class="coverage-item" style="margin-bottom: 15px;">
            <span>${index + 1}. <strong>${player.name}</strong></span>
            <div class="coverage-bar">
                <div class="coverage-fill" style="width: ${player.performance}%"></div>
            </div>
            <span>${player.performance}/100</span>
        </div>
    `).join('');
}

function displayGrowthMetrics() {
    const metricsDiv = document.getElementById('growth-metrics');
    
    const metrics = [
        { label: 'Total Players', value: players.length, change: '+12%' },
        { label: 'Events This Month', value: events.length, change: '+8%' },
        { label: 'Avg Performance', value: (players.reduce((sum, p) => sum + p.performance, 0) / players.length).toFixed(1), change: '+5%' },
        { label: 'Team Attendance', value: `${(players.reduce((sum, p) => sum + p.attendance, 0) / players.length * 100).toFixed(0)}%`, change: '+3%' }
    ];

    metricsDiv.innerHTML = metrics.map(metric => `
        <div style="padding: 15px; background-color: #f9f9f9; border-radius: 8px; margin-bottom: 10px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <div style="color: #7f8c8d; font-size: 0.9em;">${metric.label}</div>
                    <div style="font-size: 1.5em; font-weight: bold; color: #2c3e50;">${metric.value}</div>
                </div>
                <div style="color: #2ecc71; font-weight: bold;">${metric.change}</div>
            </div>
        </div>
    `).join('');
}

// ==================== COMMUNICATION ====================
function showNewMessageModal() {
    alert('New message feature - Select a player or team to message');
}

function sendMessage() {
    const input = document.getElementById('message-input');
    const message = input.value.trim();
    
    if (message) {
        // Add message logic here
        alert('Message sent: ' + message);
        input.value = '';
    }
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
