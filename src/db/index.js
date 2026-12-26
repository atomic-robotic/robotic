// src/db/index.js â€” ظ„ط§غŒظ‡ ط¯ط³طھط±ط³غŒ ط¨ظ‡ ط¯غŒطھط§ط¨غŒط³ ط¨ط§ ط¯ظˆ ط±ط§ظ†ظ†ط¯ظ‡
//   â€¢ ط¨ط§ طھظ†ط¸غŒظ… DATABASE_URL  â†’ PostgreSQL (Neon ط¯ط± ظ…ط­غŒط· Render)
//   â€¢ ط¨ط¯ظˆظ† ط¢ظ†                â†’ SQLite ظ…ط­ظ„غŒ (طھظˆط³ط¹ظ‡ ظˆ طھط³طھ)
// ط±ط§ط¨ط· غŒع©ط³ط§ظ†: db.get / db.all / db.run / db.exec + transaction
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const config = require("../config");
const { POSTGRES, SQLITE, DEFAULT_SETTINGS } = require("./schema");

const driver = config.databaseUrl ? "postgres" : "sqlite";
let sqliteDb = null;
let pool = null;

/** طھط¨ط¯غŒظ„ ظ¾ط§ط±ط§ظ…طھط±ظ‡ط§ ط¨ظ‡ ظپط±ظ…طھ ط³ط§ط²ع¯ط§ط± ط¨ط§ ظ‡ط± ط±ط§ظ†ظ†ط¯ظ‡ */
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
      const isInsert = /^\s*INSERT/i.test(text);
      const hasReturning = /RETURNING/i.test(text);
      // جدول settings کلید اصلی‌اش key است (id ندارد)
      const isSettingsInsert = /^\s*INSERT\s+INTO\s+settings\b/i.test(text);
      if (isInsert && !hasReturning && !isSettingsInsert) text += " RETURNING id";
      const res = await getExecutor().query(text, normalizeParams(params, false));
      const row = res.rows[0] || null;
      return {
        lastInsertRowid: row && row.id !== undefined ? Number(row.id) : null,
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
  // ط®ط·ط§غŒ ط§طھطµط§ظ„ ط±ط§ ط´ظپط§ظپ ع¯ط²ط§ط±ط´ ظ…غŒâ€Œط¯ظ‡غŒظ…
  pool.on("error", (err) => console.error("[db] pool error:", err.message));
  await pool.query(POSTGRES);
  await seedSettings();
}

/** ط¯ط±ط¬ طھظ†ط¸غŒظ…ط§طھ ظ¾غŒط´â€Œظپط±ط¶ ظپظ‚ط· ط¨ط±ط§غŒ ع©ظ„غŒط¯ظ‡ط§غŒغŒ ع©ظ‡ ظ‡ظ†ظˆط² ظˆط¬ظˆط¯ ظ†ط¯ط§ط±ظ†ط¯ */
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
