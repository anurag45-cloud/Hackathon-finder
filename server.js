const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
// Serve static frontend files from current directory
app.use(express.static(path.join(__dirname)));

let db;

// Initialize Database
async function initDb() {
    db = await open({
        filename: './database.sqlite',
        driver: sqlite3.Database
    });

    // Create Tables
    await db.exec(`
        CREATE TABLE IF NOT EXISTS hackathons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT,
            platform TEXT,
            date TEXT,
            prizePool INTEGER,
            type TEXT,
            city TEXT,
            imageEmoji TEXT,
            trending BOOLEAN
        );

        CREATE TABLE IF NOT EXISTS teammates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            title TEXT,
            emoji TEXT,
            skills TEXT -- stored as comma-separated string
        );

        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE,
            city TEXT
        );
    `);

    // Seed Data if empty
    const hackCount = await db.get('SELECT COUNT(*) as count FROM hackathons');
    if (hackCount.count === 0) {
        console.log("Seeding hackathons...");
        const initialHackathons = [
            ["ETHGlobal San Francisco 2026", "ETHGlobal", "Oct 15 - 17, 2026", 150000, "In-Person", "San Francisco", "🌉", 1],
            ["Global AI Hack 2026", "Devpost", "Nov 01 - 05, 2026", 50000, "Online", "Global", "🤖", 1],
            ["FinTech Innovation Challenge", "Company", "Dec 10 - 12, 2026", 25000, "In-Person", "London", "💷", 1],
            ["Unstop Green Tech Summit", "Unstop", "Sep 20 - 25, 2026", 10000, "Online", "Global", "🌱", 0],
            ["Solana Bootcamp & Hackathon", "Company", "Oct 25 - 28, 2026", 100000, "In-Person", "Bangalore", "☀️", 1],
            ["HealthTech Build Weekend", "Devpost", "Nov 15 - 17, 2026", 5000, "Online", "Global", "🏥", 0],
            ["Web3 Builders London", "ETHGlobal", "Jan 10 - 12, 2027", 75000, "In-Person", "London", "🇬🇧", 0],
            ["Open Source AI Hackathon", "Unstop", "Oct 05 - 10, 2026", 15000, "Online", "Global", "🧠", 0]
        ];
        for (const h of initialHackathons) {
            await db.run(`INSERT INTO hackathons (title, platform, date, prizePool, type, city, imageEmoji, trending) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, h);
        }
    }

    const teamCount = await db.get('SELECT COUNT(*) as count FROM teammates');
    if (teamCount.count === 0) {
        console.log("Seeding teammates...");
        const initialTeammates = [
            ["Alex Johnson", "Full Stack Developer", "👨‍💻", "Web Dev,Blockchain"],
            ["Sarah Chen", "Machine Learning Engineer", "👩‍🔬", "AI/ML,Web Dev"],
            ["David Kim", "Product Designer", "🎨", "UI/UX"],
            ["Priya Patel", "iOS/Android Developer", "📱", "Mobile,UI/UX"],
            ["James Wilson", "Smart Contract Dev", "⛓️", "Blockchain"],
            ["Elena Rodriguez", "Frontend Specialist", "✨", "Web Dev,UI/UX"]
        ];
        for (const t of initialTeammates) {
            await db.run(`INSERT INTO teammates (name, title, emoji, skills) VALUES (?, ?, ?, ?)`, t);
        }
    }
}

// ==========================================
// API ROUTES
// ==========================================

// GET /api/hackathons
app.get('/api/hackathons', async (req, res) => {
    try {
        const hackathons = await db.all('SELECT * FROM hackathons');
        // Convert trending back to boolean for frontend convenience
        const formatted = hackathons.map(h => ({
            ...h,
            trending: h.trending === 1
        }));
        res.json(formatted);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/teammates
app.get('/api/teammates', async (req, res) => {
    try {
        const teammates = await db.all('SELECT * FROM teammates');
        // Convert comma-separated string back to array
        const formatted = teammates.map(t => ({
            ...t,
            skills: t.skills.split(',').filter(s => s)
        }));
        res.json(formatted);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/teammates
app.post('/api/teammates', async (req, res) => {
    const { name, title, emoji, skills } = req.body;
    
    if (!name || (!skills || skills.length === 0)) {
        return res.status(400).json({ error: 'Name and at least one skill are required' });
    }

    try {
        const result = await db.run(
            `INSERT INTO teammates (name, title, emoji, skills) VALUES (?, ?, ?, ?)`,
            [name, title || 'Developer', emoji || '💻', skills.join(',')]
        );
        res.status(201).json({ success: true, id: result.lastID });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/login
app.post('/api/login', async (req, res) => {
    const { email, city } = req.body;
    if (!email || !city) {
        return res.status(400).json({ error: 'Email and city are required' });
    }

    try {
        // Check if user exists
        let user = await db.get('SELECT * FROM users WHERE email = ?', [email]);
        
        if (!user) {
            // Create new user
            const result = await db.run('INSERT INTO users (email, city) VALUES (?, ?)', [email, city]);
            user = { id: result.lastID, email, city };
        } else {
            // Update city just in case it changed
            await db.run('UPDATE users SET city = ? WHERE id = ?', [city, user.id]);
            user.city = city;
        }

        res.json(user);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/login
app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    // Hardcoded credentials for simplicity 
    if (username === 'admin' && password === 'admin123') {
        res.json({ success: true, token: 'admin-mock-token-999' });
    } else {
        res.status(401).json({ error: 'Invalid admin credentials' });
    }
});

// POST /api/admin/hackathons
app.post('/api/admin/hackathons', async (req, res) => {
    const { title, platform, date, prizePool, type, city, imageEmoji, trending, token } = req.body;
    
    // Very basic authorization check
    if (token !== 'admin-mock-token-999') {
        return res.status(403).json({ error: 'Unauthorized' });
    }

    try {
        const result = await db.run(
            `INSERT INTO hackathons (title, platform, date, prizePool, type, city, imageEmoji, trending) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [title, platform, date, prizePool, type, city || '', imageEmoji || '🚀', trending ? 1 : 0]
        );
        res.status(201).json({ success: true, id: result.lastID });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Fallback to serving index.html for unknown GET routes (SPA behavior)
// In Express 5, we use a more explicit catch-all if needed, but for SPAs, 
// a simple middleware or a named wildcard usually works.
app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(path.join(__dirname, 'index.html'));
    } else {
        next();
    }
});

// Start Server
initDb().then(() => {
    app.listen(PORT, () => {
        console.log(`Server is running on http://localhost:${PORT}`);
    });
}).catch(err => {
    console.error('Failed to initialize database:', err);
});
