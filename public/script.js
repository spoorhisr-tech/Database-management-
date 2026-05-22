document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    // Theme Toggle
    const themeToggle = document.getElementById('theme-toggle');
    const sunIcon = document.getElementById('theme-icon-sun');
    const moonIcon = document.getElementById('theme-icon-moon');
    
    // Check for saved theme
    if (localStorage.getItem('theme') === 'light') {
        document.body.classList.add('light-mode');
        sunIcon.classList.remove('hidden');
        moonIcon.classList.add('hidden');
    }

    themeToggle.addEventListener('click', () => {
        document.body.classList.toggle('light-mode');
        const isLight = document.body.classList.contains('light-mode');
        localStorage.setItem('theme', isLight ? 'light' : 'dark');
        
        sunIcon.classList.toggle('hidden');
        moonIcon.classList.toggle('hidden');
        
        showToast(`Switched to ${isLight ? 'Light' : 'Dark'} mode`);
    });

    const loginView = document.getElementById('login-view');
    const dashboardView = document.getElementById('dashboard-view');
    const candidateList = document.getElementById('candidate-list');
    const navItems = document.querySelectorAll('.nav-item');
    const tabContents = document.querySelectorAll('.tab-content');
    const votedMessage = document.getElementById('voted-message');
    
    let currentUser = null;
    let myChart = null;
    let deptChart = null;
    let postChart = null;
    let currentFilter = 'all';
    let electionSettings = {};

    // Toast Notification System
    function showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        const icon = type === 'success' 
            ? `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check-circle-2"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="m9 12 2 2 4-4"/></svg>`
            : `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x-circle"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>`;

        toast.innerHTML = `<span>${icon}</span><p>${message}</p>`;
        container.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100px)';
            setTimeout(() => toast.remove(), 400);
        }, 3000);
    }

    // Auth & Login
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = {
            student_id: document.getElementById('std_id').value.trim(),
            password: document.getElementById('password').value.trim()
        };

        console.log('Login attempt:', data);

        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        console.log('Response status:', res.status);

        if (res.ok) {
            currentUser = await res.json();
            console.log('Login successful:', currentUser);
            if (currentUser.student_id.includes('admin') || currentUser.student_id === '2026001') {
                document.body.classList.add('is-admin');
            }
            loginView.classList.add('hidden');
            dashboardView.classList.remove('hidden');
            document.getElementById('user-name').textContent = `Welcome, ${currentUser.name}`;
            
            updateProfileTab();
            initDashboard();
        } else {
            const err = await res.json();
            console.log('Login failed:', err);
            showToast(err.error, 'error');
        }
    });

    function updateProfileTab() {
        if (!currentUser) return;
        document.getElementById('profile-name').textContent = currentUser.name;
        document.getElementById('profile-id').textContent = `ID: ${currentUser.student_id}`;
        document.getElementById('profile-dept').textContent = currentUser.department || 'Engineering';
        document.getElementById('profile-token').textContent = currentUser.token || 'Not Assigned';
        
        const status = document.getElementById('profile-status');
        if (currentUser.has_voted) {
            status.textContent = 'Voted';
            status.classList.add('voted');
        } else {
            status.textContent = 'Not Voted';
            status.classList.remove('voted');
        }
    }

    async function initDashboard() {
        await fetchSettings();
        updateTurnout();
        handlePhases();
    }

    async function fetchSettings() {
        const res = await fetch('/api/settings');
        electionSettings = await res.json();
        
        // Pre-fill admin inputs if they exist
        if (document.getElementById('election-start-input')) {
            document.getElementById('election-start-input').value = electionSettings.start_time || '';
            document.getElementById('election-end-input').value = electionSettings.end_time || '';
        }
    }

    function handlePhases() {
        const phase = electionSettings.election_phase;
        const badge = document.getElementById('election-status-badge');
        const startNotice = document.getElementById('election-start-notice');
        
        // Reset
        document.getElementById('pre-election-message').classList.add('hidden');
        document.getElementById('ended-election-message').classList.add('hidden');
        candidateList.classList.remove('hidden');

        const startTimeStr = electionSettings.start_time ? new Date(electionSettings.start_time).toLocaleString() : 'TBD';
        const endTimeStr = electionSettings.end_time ? new Date(electionSettings.end_time).toLocaleString() : 'TBD';

        if (phase === 'pre') {
            badge.textContent = '● Coming Soon';
            badge.style.color = 'var(--secondary)';
            document.getElementById('pre-election-message').classList.remove('hidden');
            startNotice.innerHTML = `Voting is scheduled to start at: <strong>${startTimeStr}</strong>. Please check back then.`;
            loadCandidates(); 
            loadAllCandidates(); 
        } else if (phase === 'ongoing') {
            badge.textContent = '● Election Active';
            badge.style.color = 'var(--success)';
            if (currentUser.has_voted) {
                candidateList.classList.add('hidden');
                document.getElementById('voted-message').classList.remove('hidden');
            } else {
                loadCandidates();
            }
            loadAllCandidates();
        } else if (phase === 'ended') {
            badge.textContent = '● Election Ended';
            badge.style.color = 'var(--error)';
            document.getElementById('ended-election-message').classList.remove('hidden');
            candidateList.classList.add('hidden');
            loadResults();
            loadAllCandidates();
        }
    }

    // Candidates & Filtering
    async function loadCandidates() {
        candidateList.innerHTML = Array(3).fill(0).map(() => `<div class="card skeleton" style="height: 250px;"></div>`).join('');
        const res = await fetch('/api/candidates');
        let candidates = await res.json();
        
        if (currentFilter !== 'all') {
            candidates = candidates.filter(c => c.post === currentFilter);
        }

        candidateList.innerHTML = '';
        candidates.forEach(c => {
            const card = document.createElement('div');
            card.className = 'card candidate-card';
            card.innerHTML = `
                <span class="candidate-dept">${c.department}</span>
                <div class="candidate-img">
                    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-user"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                </div>
                <h3>${c.name}</h3>
                <p class="post">${c.post}</p>
                <p class="candidate-desc">${c.description || 'Dedicated to serving the student community.'}</p>
                ${(electionSettings.election_phase === 'ongoing' && !currentUser.has_voted) ? `<button onclick="castVote(event, ${c.candidate_id})" class="btn btn-vote">Cast Vote</button>` : ''}
            `;
            candidateList.appendChild(card);
        });
    }

    async function loadAllCandidates() {
        const container = document.getElementById('all-candidates-list');
        if (!container) return;
        
        const res = await fetch('/api/candidates');
        const candidates = await res.json();
        
        container.innerHTML = '';
        candidates.forEach(c => {
            const card = document.createElement('div');
            card.className = 'card candidate-card';
            card.innerHTML = `
                <span class="candidate-dept">${c.department}</span>
                <div class="candidate-img">
                    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-user"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                </div>
                <h3>${c.name}</h3>
                <p class="post">${c.post}</p>
                <p class="candidate-desc">${c.description || 'Dedicated to serving the student community.'}</p>
            `;
            container.appendChild(card);
        });
    }

    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.post;
            loadCandidates();
        });
    });

    // Admin Functions
    window.updatePhase = async (phase) => {
        const data = {
            phase,
            start_time: document.getElementById('election-start-input').value,
            end_time: document.getElementById('election-end-input').value
        };
        const res = await fetch('/api/admin/update-phase', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'x-admin-token': 'pass123'
            },
            body: JSON.stringify(data)
        });
        if (res.ok) {
            showToast(`Election settings updated`);
            initDashboard();
        }
    };

    async function loadLogs() {
        const res = await fetch('/api/admin/logs', {
            headers: {
                'x-admin-token': 'pass123'
            }
        });
        const logs = await res.json();
        const tbody = document.getElementById('logs-body');
        tbody.innerHTML = '';
        logs.forEach(log => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><code>${log.student_id}</code></td>
                <td><span class="status-tag ${log.action === 'LOGIN_FAILED' ? 'error' : 'voted'}">${log.action}</span></td>
                <td>${new Date(log.timestamp).toLocaleString()}</td>
                <td>${log.details}</td>
            `;
            tbody.appendChild(tr);
        });
    }

    const regForm = document.getElementById('register-student-form');
    if (regForm) {
        regForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = {
                student_id: document.getElementById('reg_id').value,
                name: document.getElementById('reg_name').value,
                department: document.getElementById('reg_dept').value,
                password: document.getElementById('reg_pass').value || 'pass123'
            };
            const res = await fetch('/api/admin/register-student', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'x-admin-token': 'pass123'
                },
                body: JSON.stringify(data)
            });
            const result = await res.json();
            if (res.ok) {
                showToast(result.message);
                e.target.reset();
                updateTurnout();
                loadStudents();
            } else {
                showToast(result.error, 'error');
            }
        });
    }

    async function loadStudents() {
        const tbody = document.getElementById('students-body');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="4">Loading...</td></tr>';
        try {
            const res = await fetch('/api/admin/students', { headers: { 'x-admin-token': 'pass123' } });
            if (!res.ok) {
                const err = await res.json();
                tbody.innerHTML = `<tr><td colspan="4">Error: ${err.error || res.statusText}</td></tr>`;
                return;
            }
            const students = await res.json();
            if (!students || students.length === 0) { tbody.innerHTML = '<tr><td colspan="4">No students found</td></tr>'; return; }
            tbody.innerHTML = '';
            students.forEach(s => {
                const tr = document.createElement('tr');
                tr.innerHTML = `<td><code>${s.student_id}</code></td><td>${s.name}</td><td>${s.department || ''}</td><td>${s.has_voted ? 'Yes' : 'No'}</td>`;
                tbody.appendChild(tr);
            });
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="4">Error: ${e.message}</td></tr>`;
        }
    }

    const refreshStudentsBtn = document.getElementById('refresh-students-btn');
    if (refreshStudentsBtn) refreshStudentsBtn.addEventListener('click', (e) => { e.preventDefault(); loadStudents(); });

    document.getElementById('add-candidate-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = {
            name: document.getElementById('c_name').value,
            post: document.getElementById('c_post').value,
            department: document.getElementById('c_dept').value,
            description: document.getElementById('c_desc').value
        };
        const res = await fetch('/api/admin/add-candidate', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'x-admin-token': 'pass123'
            },
            body: JSON.stringify(data)
        });
        if (res.ok) {
            showToast('Candidate added successfully!');
            e.target.reset();
            loadCandidates();
        }
    });

    // Core Actions
    window.castVote = async (e, candidate_id) => {
        if (!confirm('Are you sure you want to vote? This action cannot be undone.')) return;
        const res = await fetch('/api/vote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                student_id: currentUser.student_id, 
                candidate_id,
                token: currentUser.token 
            })
        });
        if (res.ok) {
            showToast('Vote successfully cast!');
            currentUser.has_voted = 1;
            handlePhases();
            updateTurnout();
        } else {
            const err = await res.json();
            showToast(err.error, 'error');
        }
    };

    // Navigation & Tab Management
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            if (item.classList.contains('logout-btn')) { window.location.reload(); return; }
            const target = item.dataset.tab;
            
            // Update Active State
            navItems.forEach(i => i.classList.remove('active'));
            item.classList.add('active');
            
            // Switch Tabs
            tabContents.forEach(c => c.classList.add('hidden'));
            document.getElementById(`${target}-section`).classList.remove('hidden');
            
            // Dynamic Title
            const titles = {
                'vote': 'Vote Now',
                'candidates': 'Candidates',
                'results': 'Live Results',
                'profile': 'My Profile',
                'guidelines': 'Election Guidelines',
                'admin': 'Admin Control',
                'logs': 'System Audit Logs'
            };
            document.getElementById('page-title').textContent = titles[target] || 'Dashboard';
            
            // Tab Specific Actions
            if (target === 'results') loadResults();
            if (target === 'candidates') loadAllCandidates();
            if (target === 'profile') updateProfileTab();
            if (target === 'logs') loadLogs();
            if (target === 'admin') { loadLogs(); loadStudents(); }
        });
    });

    async function updateTurnout() {
        const statsRes = await fetch('/api/stats');
        const stats = await statsRes.json();
        const percentage = stats.total_students > 0 ? (stats.total_votes / stats.total_students) * 100 : 0;
        document.getElementById('total-votes').textContent = stats.total_votes;
        document.getElementById('turnout-progress').style.width = `${percentage}%`;
        document.getElementById('turnout-text').textContent = `${stats.total_votes} out of ${stats.total_students} registered students voted (${percentage.toFixed(1)}%)`;
    }

    async function loadResults() {
        const res = await fetch('/api/results');
        const results = await res.json();
        const analyticsRes = await fetch('/api/analytics');
        const analytics = await analyticsRes.json();
        
        const maxVotes = Math.max(...results.map(r => r.vote_count));
        const tbody = document.getElementById('leaderboard-body');
        tbody.innerHTML = '';
        results.forEach(r => {
            const isWinner = r.vote_count === maxVotes && maxVotes > 0;
            const tr = document.createElement('tr');
            tr.innerHTML = `<td><strong>${r.name}</strong> ${isWinner ? '<span class="leader-badge">🏆 Winner</span>' : ''}</td><td>${r.post}</td><td>${r.vote_count}</td>`;
            tbody.appendChild(tr);
        });
        
        renderCharts(results, analytics);
    }

    function renderCharts(results, analytics) {
        const config = { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: '#f8fafc' } } } };
        
        const ctx1 = document.getElementById('resultsChart').getContext('2d');
        if (myChart) myChart.destroy();
        myChart = new Chart(ctx1, { type: 'pie', data: { labels: results.map(r => r.name), datasets: [{ data: results.map(r => r.vote_count), backgroundColor: ['#06b6d4', '#a855f7', '#10b981', '#f59e0b'], borderColor: '#030712', borderWidth: 2 }] }, options: config });

        const ctx2 = document.getElementById('postChart').getContext('2d');
        if (postChart) postChart.destroy();
        postChart = new Chart(ctx2, { type: 'bar', data: { labels: analytics.postData.map(p => p.post), datasets: [{ data: analytics.postData.map(p => p.total_votes), backgroundColor: 'rgba(168, 85, 247, 0.6)', borderColor: '#a855f7', borderWidth: 1 }] }, options: { ...config, scales: { y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } }, x: { grid: { display: false }, ticks: { color: '#94a3b8' } } }, plugins: { legend: { display: false } } } });

        const ctx3 = document.getElementById('deptChart').getContext('2d');
        if (deptChart) deptChart.destroy();
        deptChart = new Chart(ctx3, { type: 'doughnut', data: { labels: analytics.departmentData.map(d => d.department), datasets: [{ data: analytics.departmentData.map(d => d.count), backgroundColor: ['#22d3ee', '#818cf8', '#fb7185', '#34d399'], borderColor: '#030712', borderWidth: 2 }] }, options: { ...config, cutout: '70%', plugins: { legend: { position: 'bottom', labels: { color: '#f8fafc' } } } } });
    }
});
