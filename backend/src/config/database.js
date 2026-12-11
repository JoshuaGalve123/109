const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const config = require('./env');

fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });

const db = new Database(config.databasePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

module.exports = db;
