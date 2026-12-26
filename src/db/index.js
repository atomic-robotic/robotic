// src/db/index.js — لایه دسترسی به دیتابیس با دو راننده
//   • با تنظیم DATABASE_URL  → PostgreSQL (Neon در محیط Render)
//   • بدون آن                → SQLite محلی (توسعه و تست)
// رابط یکسان: db.get / db.all / db.run / db.exec + transaction
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const config = require("../config");
const { POSTGRES, SQLITE, DEFAULT_SETTINGS } = require("./schema");

const driver = config.databaseUrl ? "postgres" : "sqlite";
let sqliteDb = null;
let pool = null;

/** تبدیل پارامترها به فرمت سازگار با هر راننده */
function normalizeParams(params, forSqlite) {
  return params.map((p) => {
    if (p === undefined) return null;
    if (p instanceof Date) return p.toISOString();
    if (forSqlite && typeof p === "boolean") return p ? 1 : 0;
    return p;
  });
}

function toPg(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

function createHelpers(executor = null) {
  const getExecutor = () => executor || pool;

  const helpers = {
    get: async (sql, params = []) => {
      if (driver === "sqlite") {
        const row = sqliteDb.prepare(sql).get(...normalizeParams(params, true));
        return row || null;
      }
      const res = await getExecutor().query(toPg(sql), normalizeParams(params, false));
      return res.rows[0] || null;
    },

    all: async (sql, params = []) => {
      if (driver === "sqlite") {
        return sqliteDb.prepare(sql).all(...normalizeParams(params, true));
      }
      const res = await getExecutor().query(toPg(sql), normalizeParams(params, false));
      return res.rows;
    },

    run: async (sql, params = []) => {
      if (driver === "sqlite") {
        const stmt = sqliteDb.prepare(sql);
        const p = normalizeParams(params, true);
        if (/RETURNING/i.test(sql)) {
          const rows = stmt.all(...p);
          const first = rows[0] || null;
          return {
            lastInsertRowid: first ? Number(first.id) : null,
            changes: rows.length,
          };
        }
        const r = stmt.run(...p);
        return { lastInsertRowid: Number(r.lastInsertRowid), changes: r.changes };
      }
      let text = toPg(sql);
      if (/^\s*INSERT/i.test(text) && !/RETURNING/i.test(text)) text += " RETURNING id";
      const res = await getExecutor().query(text, normalizeParams(params, false));
      return {
        lastInsertRowid: res.rows[0] ? Number(res.rows[0].id) : null,
        changes: res.rowCount,
      };
    },

    exec: async (sql) => {
      if (driver === "sqlite") return sqliteDb.exec(sql);
      return getExecutor().query(sql);
    },
  };

  return helpers;
}

const db = createHelpers();

async function initDb() {
  if (driver === "sqlite") {
    const dataDir = path.join(config.root, "data");
    fs.mkdirSync(dataDir, { recursive: true });
    sqliteDb = new (require("node:sqlite").DatabaseSync)(path.join(dataDir, "robotics.sqlite"));
    sqliteDb.exec("PRAGMA journal_mode = WAL;");
    sqliteDb.exec("PRAGMA foreign_keys = ON;");
    sqliteDb.exec(SQLITE);
    await seedSettings();
    return;
  }

  const { Pool } = require("pg");
  pool = new Pool({
    connectionString: config.databaseUrl,
    ssl: config.pgSslMode === "disable" ? false : { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  });
  // خطای اتصال را شفاف گزارش می‌دهیم
  pool.on("error", (err) => console.error("[db] pool error:", err.message));
  await pool.query(POSTGRES);
  await seedSettings();
}

/** درج تنظیمات پیش‌فرض فقط برای کلیدهایی که هنوز وجود ندارند */
async function seedSettings() {
  for (const [key, value] of DEFAULT_SETTINGS) {
    const existing = await db.get("SELECT value FROM settings WHERE key = ?", [key]);
    if (!existing) {
      await db.run("INSERT INTO settings (key, value) VALUES (?, ?)", [key, value]);
    }
  }
}

async function transaction(fn) {
  if (driver === "sqlite") {
    sqliteDb.exec("BEGIN");
    try {
      const result = await fn(createHelpers());
      sqliteDb.exec("COMMIT");
      return result;
    } catch (err) {
      sqliteDb.exec("ROLLBACK");
      throw err;
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(createHelpers(client));
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function closeDb() {
  if (driver === "sqlite" && sqliteDb) {
    try {
      sqliteDb.close();
    } catch (_) {}
    sqliteDb = null;
    return;
  }
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = { db, transaction, initDb, closeDb, driver };
