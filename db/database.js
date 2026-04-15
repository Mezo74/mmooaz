const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'store.db');

let db = null;

async function initDatabase() {
    const SQL = await initSqlJs();

    // Load existing DB or create new
    if (fs.existsSync(DB_PATH)) {
        const buffer = fs.readFileSync(DB_PATH);
        db = new SQL.Database(buffer);
    } else {
        db = new SQL.Database();
    }

    // Enable WAL mode equivalent
    db.run("PRAGMA journal_mode=DELETE;");
    db.run("PRAGMA foreign_keys=ON;");

    // Create tables
    db.run(`
        CREATE TABLE IF NOT EXISTS admins (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'staff',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS categories (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            slug TEXT UNIQUE NOT NULL,
            description TEXT DEFAULT '',
            icon TEXT DEFAULT 'category',
            sort_order INTEGER DEFAULT 0,
            active INTEGER DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS products (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            slug TEXT UNIQUE NOT NULL,
            description TEXT DEFAULT '',
            price REAL NOT NULL DEFAULT 0,
            original_price REAL DEFAULT 0,
            category_id TEXT,
            badge TEXT DEFAULT '',
            emoji TEXT DEFAULT '📦',
            delivery_type TEXT DEFAULT 'instant',
            delivery_data TEXT DEFAULT '{}',
            active INTEGER DEFAULT 1,
            images TEXT DEFAULT '[]',
            features TEXT DEFAULT '[]',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS orders (
            id TEXT PRIMARY KEY,
            order_number TEXT UNIQUE NOT NULL,
            customer_email TEXT NOT NULL,
            customer_name TEXT DEFAULT '',
            items TEXT NOT NULL DEFAULT '[]',
            subtotal REAL DEFAULT 0,
            fee REAL DEFAULT 0,
            discount REAL DEFAULT 0,
            total REAL DEFAULT 0,
            status TEXT DEFAULT 'pending',
            delivery_status TEXT DEFAULT 'pending',
            delivery_data TEXT DEFAULT '{}',
            promo_code TEXT DEFAULT '',
            payment_method TEXT DEFAULT 'card',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    `);

    // Create default admin if none exists
    const adminCount = db.exec("SELECT COUNT(*) as count FROM admins");
    const count = adminCount[0]?.values[0]?.[0] || 0;

    if (count === 0) {
        const { v4: uuidv4 } = require('uuid');
        const hash = bcrypt.hashSync('admin123', 10);
        db.run(
            "INSERT INTO admins (id, username, password_hash, role) VALUES (?, ?, ?, ?)",
            [uuidv4(), 'admin', hash, 'owner']
        );
        console.log('✨ Default admin created: admin / admin123');
    }

    // Default settings
    const settingsCount = db.exec("SELECT COUNT(*) FROM settings");
    const sCount = settingsCount[0]?.values[0]?.[0] || 0;
    if (sCount === 0) {
        db.run("INSERT OR IGNORE INTO settings (key, value) VALUES ('site_name', 'Mezo Store')");
        db.run("INSERT OR IGNORE INTO settings (key, value) VALUES ('fee_percentage', '2')");
        db.run("INSERT OR IGNORE INTO settings (key, value) VALUES ('currency', 'USD')");
    }

    saveDatabase();
    console.log('✅ Database initialized');
    return db;
}

function saveDatabase() {
    if (db) {
        const data = db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(DB_PATH, buffer);
    }
}

function getDb() {
    return db;
}

// Helper: run query and return results as array of objects
function queryAll(sql, params = []) {
    const stmt = db.prepare(sql);
    if (params.length) stmt.bind(params);
    const results = [];
    while (stmt.step()) {
        results.push(stmt.getAsObject());
    }
    stmt.free();
    return results;
}

function queryOne(sql, params = []) {
    const results = queryAll(sql, params);
    return results[0] || null;
}

function runSql(sql, params = []) {
    db.run(sql, params);
    saveDatabase();
}

module.exports = { initDatabase, getDb, saveDatabase, queryAll, queryOne, runSql };
