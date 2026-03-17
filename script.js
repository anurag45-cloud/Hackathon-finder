/**
 * Hackathon Finder - Main Application Logic
 */

// ==========================================
// MOCK DATA
// ==========================================

let hackathons = [];
let teammates = [];

// ==========================================
// STATE & INIT
// ==========================================

let currentUser = null; // { email, city }
let adminToken = null;

document.addEventListener('DOMContentLoaded', async () => {
    initNavigation();
    initModals();
    initFilters();
    initAdmin();
    
    // Fetch Data from Backend
    try {
        const [hackRes, teamRes] = await Promise.all([
            fetch('/api/hackathons'),
            fetch('/api/teammates')
        ]);
        
        if(hackRes.ok) hackathons = await hackRes.json();
        if(teamRes.ok) teammates = await teamRes.json();
    } catch (err) {
        console.error("Failed to fetch data:", err);
    }

    // Initial Render
    renderHackathons(hackathons, 'trending-grid', true); // only trending for home
    renderHackathons(hackathons, 'explore-grid', false);
    renderTeammates(teammates);
});

// ==========================================
// NAVIGATION (SPA Routing)
// ==========================================

function initNavigation() {
    const navLinks = document.querySelectorAll('.nav-link[data-target]');
    const views = document.querySelectorAll('.view-section');
    const logo = document.getElementById('nav-logo');
    const viewAllTrending = document.getElementById('view-all-trending');
    const bgSearchBtn = document.getElementById('hero-search-btn');

    function switchView(targetId) {
        // Hide all
        views.forEach(view => {
            view.classList.remove('active');
            setTimeout(() => view.classList.add('hidden'), 300); // Wait for fade out
        });
        
        // Remove active class from links
        navLinks.forEach(link => link.classList.remove('active'));

        // Show target
        setTimeout(() => {
            views.forEach(view => {
                if(view.id !== targetId) view.classList.add('hidden');
            });
            const targetView = document.getElementById(targetId);
            targetView.classList.remove('hidden');
            // Small delay to allow display block to process before opacity transition
            setTimeout(() => targetView.classList.add('active'), 10);
        }, 300);

        // Highlight nav tie
        const activeLink = document.querySelector(`.nav-link[data-target="${targetId}"]`);
        if(activeLink) activeLink.classList.add('active');
        
        // Scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            switchView(link.getAttribute('data-target'));
        });
    });

    // Logo returns home
    logo.addEventListener('click', (e) => {
        e.preventDefault();
        switchView('home-view');
    });

    // "View All" on home goes to explore
    viewAllTrending.addEventListener('click', (e) => {
        e.preventDefault();
        switchView('explore-view');
    });

    // Hero search btn goes to explore and searches
    bgSearchBtn.addEventListener('click', () => {
        const query = document.getElementById('hero-search').value;
        document.getElementById('explore-search').value = query;
        switchView('explore-view');
        filterHackathons(); // trigger filter
    });
}

// ==========================================
// MODALS & AUTHENTICATION
// ==========================================

function initModals() {
    const loginBtn = document.getElementById('login-btn');
    const footerAdminBtn = document.getElementById('footer-admin-login-trigger');
    const openProfileBtn = document.getElementById('open-profile-modal-btn');
    
    // Modals
    const modal = document.getElementById('login-modal');
    const adminModal = document.getElementById('admin-login-modal');
    const profileModal = document.getElementById('profile-modal');
    
    // Close Btns
    const closeBtn = document.getElementById('close-login');
    const closeAdminBtn = document.getElementById('close-admin-login');
    const closeProfileBtn = document.getElementById('close-profile-modal');
    
    // Forms
    const loginForm = document.getElementById('login-form');
    const adminLoginForm = document.getElementById('admin-login-form');
    const profileForm = document.getElementById('profile-form');
    
    function openModal(modalEl) {
        modalEl.classList.remove('hidden');
        document.body.style.overflow = 'hidden'; // prevent background scrolling
    }

    function closeModal(modalEl) {
        modalEl.classList.add('hidden');
        document.body.style.overflow = 'auto';
    }

    loginBtn.addEventListener('click', (e) => { e.preventDefault(); openModal(modal); });
    
    // Hidden Footer Admin trigger
    footerAdminBtn.addEventListener('click', (e) => {
        e.preventDefault();
        openModal(adminModal);
    });

    openProfileBtn.addEventListener('click', (e) => {
        e.preventDefault();
        openModal(profileModal);
    });

    closeBtn.addEventListener('click', () => closeModal(modal));
    closeAdminBtn.addEventListener('click', () => closeModal(adminModal));
    closeProfileBtn.addEventListener('click', () => closeModal(profileModal));
    
    // Close on overlay click
    modal.addEventListener('click', (e) => {
        if(e.target === modal) closeModal(modal);
    });
    adminModal.addEventListener('click', (e) => {
        if(e.target === adminModal) closeModal(adminModal);
    });
    profileModal.addEventListener('click', (e) => {
        if(e.target === profileModal) closeModal(profileModal);
    });

    // Handle Login Submit
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const emailInput = loginForm.querySelector('input[type="email"]').value;
        const cityInput = document.getElementById('user-city').value;
        
        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: emailInput.trim(), city: cityInput.trim() })
            });

            if(response.ok) {
                const userData = await response.json();
                currentUser = userData; // { id, email, city }

                // Update UI
                loginBtn.innerHTML = '<i class="fa-solid fa-user"></i> My Profile';
                loginBtn.classList.remove('nav-btn-solid');
                loginBtn.classList.add('nav-btn-outline');
                
                // Enable local recommendations
                document.getElementById('local-filter-container').classList.remove('hidden');
                document.getElementById('user-city-display').innerText = currentUser.city || 'Me';

                alert(`Welcome! We will now recommend hackathons near ${currentUser.city || 'you'}.`);
                closeModal(modal);
                filterHackathons(); // re-filter based on new login state if needed
            } else {
                alert("Login failed.");
            }
        } catch (err) {
            console.error("Login error", err);
            alert("Error connecting to server.");
        }
    });

    // Handle Admin Login Submit
    adminLoginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const usernameInput = document.getElementById('admin-user-input').value;
        const passInput = document.getElementById('admin-pass-input').value;

        try {
            const response = await fetch('/api/admin/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: usernameInput, password: passInput })
            });

            if (response.ok) {
                const data = await response.json();
                adminToken = data.token; // save fake token

                // Update UI: Reveal Admin link in nav
                document.getElementById('nav-admin').style.display = 'block';

                closeModal(adminModal);
                
                // Automatically route to admin view
                const activeViewIds = ['home-view', 'explore-view', 'teammates-view', 'admin-view'];
                activeViewIds.forEach(id => {
                    const el = document.getElementById(id);
                    if(id === 'admin-view') {
                        el.classList.remove('hidden');
                        setTimeout(() => el.classList.add('active'), 10);
                    } else {
                        el.classList.remove('active');
                        el.classList.add('hidden');
                    }
                });
            } else {
                alert("Invalid Admin Credentials.");
            }
        } catch (err) {
            console.error(err);
            alert("Error connecting to server.");
        }
    });

    // Handle Create Profile Submit
    profileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        // Get all checked skills
        const checkedSkills = Array.from(document.querySelectorAll('.profile-skill-input:checked'))
                                   .map(cb => cb.value);
        
        if (checkedSkills.length === 0) {
            alert("Please select at least one skill.");
            return;
        }

        const payload = {
            name: document.getElementById('profile-name').value,
            title: document.getElementById('profile-title').value,
            emoji: document.getElementById('profile-emoji').value,
            skills: checkedSkills
        };

        try {
            const res = await fetch('/api/teammates', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                // Instantly re-fetch and render teammates
                const teamRes = await fetch('/api/teammates');
                if(teamRes.ok) {
                    teammates = await teamRes.json();
                    renderTeammates(teammates);
                }
                
                closeModal(profileModal);
                profileForm.reset();
                alert("Your profile has been added to the directory!");
            } else {
                const data = await res.json();
                alert("Could not create profile: " + (data.error || "Unknown error"));
            }
        } catch (err) {
            console.error(err);
            alert("Network error.");
        }
    });

}

// ==========================================
// ADMIN DASHBOARD LOGIC
// ==========================================
function initAdmin() {
    const form = document.getElementById('add-hackathon-form');
    const successMsg = document.getElementById('admin-success-msg');

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        // Check if actually admin
        if (!adminToken) {
            alert("You are not logged in as Admin!");
            return;
        }

        const payload = {
            title: document.getElementById('admin-title').value,
            platform: document.getElementById('admin-platform').value,
            date: document.getElementById('admin-date').value,
            type: document.getElementById('admin-type').value,
            city: document.getElementById('admin-city').value,
            prizePool: parseInt(document.getElementById('admin-prize').value),
            imageEmoji: document.getElementById('admin-emoji').value,
            trending: document.getElementById('admin-trending').checked,
            token: adminToken
        };

        try {
            const res = await fetch('/api/admin/hackathons', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                // Show success
                successMsg.style.display = 'block';
                form.reset();

                // Re-fetch hackathons so the frontend is updated behind the scenes
                const hackRes = await fetch('/api/hackathons');
                if(hackRes.ok) {
                    hackathons = await hackRes.json();
                    renderHackathons(hackathons, 'trending-grid', true);
                    renderHackathons(hackathons, 'explore-grid', false);
                }

                setTimeout(() => {
                    successMsg.style.display = 'none';
                }, 3000);
            } else {
                alert("Failed to add hackathon.");
            }
        } catch (err) {
            console.error(err);
            alert("Network error updating hackathon.");
        }
    });
}

// ==========================================
// RENDERING CARDS
// ==========================================

function formatCurrency(amount) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(amount);
}

function renderHackathons(data, containerId, limitToTrending = false) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';

    let renderData = data;
    if (limitToTrending) {
        renderData = data.filter(h => h.trending).slice(0, 3);
    }

    if (renderData.length === 0) {
        container.innerHTML = `<p style="grid-column: 1/-1; text-align: center; color: var(--text-secondary); padding: 3rem;">No hackathons found matching your criteria.</p>`;
        return;
    }

    renderData.forEach(hack => {
        const card = document.createElement('div');
        card.className = 'hackathon-card';
        card.innerHTML = `
            <div class="card-image-placeholder">
                ${hack.imageEmoji}
                <div class="card-platform">${hack.platform}</div>
            </div>
            <div class="card-body">
                <h3 class="card-title">${hack.title}</h3>
                <div class="card-info">
                    <div class="info-item"><i class="fa-regular fa-calendar"></i> ${hack.date}</div>
                    <div class="info-item"><i class="fa-solid fa-location-dot"></i> ${hack.type} ${hack.type === 'In-Person' ? `(${hack.city})` : ''}</div>
                    <div class="info-item prize"><i class="fa-solid fa-trophy"></i> ${formatCurrency(hack.prizePool)}</div>
                </div>
                <div class="card-footer">
                    <button class="primary-btn w-full">View Details <span class="bonus-tag">+Bonus</span></button>
                </div>
            </div>
        `;
        container.appendChild(card);
    });

    // Update count in explore view if applicable
    if (containerId === 'explore-grid') {
        document.getElementById('hackathon-count').innerText = renderData.length;
    }
}

function renderTeammates(data) {
    const container = document.getElementById('teammates-grid');
    container.innerHTML = '';

    if (data.length === 0) {
        container.innerHTML = `<p style="grid-column: 1/-1; text-align: center; color: var(--text-secondary); padding: 3rem;">No teammates found matching these skills.</p>`;
        return;
    }

    data.forEach(person => {
        const skillsHtml = person.skills.map(s => `<span class="skill-tag">${s}</span>`).join('');
        const card = document.createElement('div');
        card.className = 'teammate-card';
        card.innerHTML = `
            <div class="avatar">${person.emoji}</div>
            <h3>${person.name}</h3>
            <p class="teammate-title">${person.title}</p>
            <div class="skills-tags">
                ${skillsHtml}
            </div>
            <button class="secondary-btn w-full mt-4">Connect</button>
        `;
        container.appendChild(card);
    });
}

// ==========================================
// FILTERING LOGIC
// ==========================================

function initFilters() {
    // Hackathon Filters
    const pFilter = document.getElementById('filter-platform');
    const tFilter = document.getElementById('filter-type');
    const prFilter = document.getElementById('filter-prize');
    const searchInput = document.getElementById('explore-search');
    const localToggle = document.getElementById('filter-local');
    const resetBtn = document.getElementById('reset-filters');
    
    const filterElements = [pFilter, tFilter, prFilter, localToggle];
    filterElements.forEach(el => el.addEventListener('change', filterHackathons));
    searchInput.addEventListener('input', filterHackathons);

    resetBtn.addEventListener('click', () => {
        pFilter.value = 'all';
        tFilter.value = 'all';
        prFilter.value = '0';
        searchInput.value = '';
        localToggle.checked = false;
        filterHackathons();
    });

    // Teammate Filters
    const skillCheckboxes = document.querySelectorAll('.skill-filter');
    skillCheckboxes.forEach(cb => cb.addEventListener('change', filterTeammates));
}

function filterHackathons() {
    const platform = document.getElementById('filter-platform').value;
    const type = document.getElementById('filter-type').value;
    const minPrize = parseInt(document.getElementById('filter-prize').value);
    const searchStr = document.getElementById('explore-search').value.toLowerCase();
    const localOnly = document.getElementById('filter-local').checked;

    const filtered = hackathons.filter(h => {
        // Dropdowns
        const matchPlatform = platform === 'all' || h.platform === platform;
        const matchType = type === 'all' || h.type === type;
        const matchPrize = h.prizePool >= minPrize;
        
        // Search text
        const matchSearch = h.title.toLowerCase().includes(searchStr) || 
                            h.platform.toLowerCase().includes(searchStr);

        // Location Recommendation (Mock logic)
        // If user toggle is active, only show if it perfectly matches their city OR it's Online
        let matchLocal = true;
        if (localOnly && currentUser) {
            matchLocal = (h.city.toLowerCase() === currentUser.city.toLowerCase()) || (h.type === 'Online');
        }

        return matchPlatform && matchType && matchPrize && matchSearch && matchLocal;
    });

    renderHackathons(filtered, 'explore-grid', false);
}

function filterTeammates() {
    const checkedSkills = Array.from(document.querySelectorAll('.skill-filter:checked')).map(cb => cb.value);
    
    if (checkedSkills.length === 0) {
        renderTeammates(teammates); // if none checked, show all
        return;
    }

    const filtered = teammates.filter(person => {
        // Check if person has ANY of the checked skills
        return person.skills.some(skill => checkedSkills.includes(skill));
    });

    renderTeammates(filtered);
}
