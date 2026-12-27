// server.js — سرور اصلی سامانه جامع انجمن رباتیک انرژی اتمی بندرعباس
const path = require("path");
const express = require("express");
const compression = require("compression");
const cookieParser = require("cookie-parser");

const config = require("./src/config");
const { db, initDb, closeDb, driver } = require("./src/db");
const { attachAdmin, hashPassword } = require("./src/middleware/auth");
const { securityHeaders, assetVersion, notFound, errorHandler } = require("./src/middleware/guards");
const { nowISO } = require("./src/utils/date");

const pagesRouter = require("./src/routes/pages");
const publicApiRouter = require("./src/routes/public-api");
const adminApiRouter = require("./src/routes/admin");

const app = express();

app.set("trust proxy", config.trustProxy);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.set("etag", "weak");

app.use(compression());
app.use(securityHeaders);
app.use(cookieParser());
app.use(express.json({ limit: "3mb" }));
app.use(express.urlencoded({ extended: true, limit: "3mb" }));
app.use(assetVersion);
app.use(attachAdmin);

// بارگذاری تنظیمات سایت برای همه قالب‌ها (settings همیشه در دسترس است)
app.use(async (req, res, next) => {
  try {
    const rows = await db.all("SELECT key, value FROM settings");
    const out = {};
    for (const r of rows) out[r.key] = r.value;
    res.locals.settings = out;
  } catch (_) {
    res.locals.settings = {};
  }
  // پیش‌فرض برای صفحات خطا (صفر تا وقتی stats واقعی لود شود)
  res.locals.stats = res.locals.stats || {
    activeContests: 0, contests: 0, ended: 0, participants: 0,
    honors: 0, students: 0, announcements: 0,
  };
  res.locals.query = res.locals.query || {};
  next();
});

// منابع استاتیک (CSS/JS/تصاویر) با کش بلندمدت
app.use(
  express.static(path.join(__dirname, "public"), {
    maxAge: config.nodeEnv === "production" ? "7d" : 0,
    etag: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith(".html")) res.setHeader("Cache-Control", "no-cache");
    },
  })
);

// فاویکون ساده (SVG داخلی)
app.get("/favicon.svg", (req, res) => {
  res.type("image/svg+xml").send(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="14" fill="#0b1220"/>
      <circle cx="32" cy="30" r="14" fill="none" stroke="#22d3ee" stroke-width="4"/>
      <circle cx="32" cy="30" r="5" fill="#a78bfa"/>
      <path d="M32 44v8M20 52h24" stroke="#22d3ee" stroke-width="4" stroke-linecap="round"/>
    </svg>`
  );
});

// ───────────────── مسیرها ─────────────────
app.use("/api/public", publicApiRouter);
app.use("/api/admin", adminApiRouter);
// دسترسی راحت‌تر: /api/stats به‌جای /api/public/stats
app.use("/api", publicApiRouter);

// مسیر سلامت‌سنجی (برای Render / هاست‌ها)
const healthHandler = async (req, res) => {
  try {
    await db.get("SELECT 1 AS ok");
    res.json({ ok: true, db: driver, uptime: Math.round(process.uptime()) });
  } catch (err) {
    res.status(500).json({ ok: false, db: driver, error: err.message });
  }
};
app.get("/api/health", healthHandler);
app.get("/healthz", healthHandler);

app.use("/", pagesRouter);

app.use(notFound);
app.use(errorHandler);

// ───────────────── ساخت اولین مدیر (فقط یک‌بار) ─────────────────
async function bootstrapAdmin() {
  const row = await db.get("SELECT COUNT(*) AS c FROM admins");
  if (Number(row?.c || 0) > 0) return;

  const { username, password, fullName } = config.bootstrapAdmin;
  if (username && password) {
    await db.run(
      "INSERT INTO admins (username, password_hash, full_name, created_at) VALUES (?, ?, ?, ?)",
      [username, await hashPassword(password), fullName, nowISO()]
    );
    console.log(`[bootstrap] مدیر «${username}» ساخته شد.`);
    return;
  }

  // حالت جدید: ورود فقط با کد (ADMIN_CODE). یک رکورد مدیر پیش‌فرض می‌سازیم.
  if (config.adminCode) {
    await db.run(
      "INSERT INTO admins (username, password_hash, full_name, created_at) VALUES (?, ?, ?, ?)",
      ["admin", await hashPassword(String(config.adminCode)), fullName || "مدیر انجمن", nowISO()]
    );
    console.log("[bootstrap] مدیر پیش‌فرض با ADMIN_CODE ساخته شد.");
    return;
  }

  if (config.nodeEnv === "production") {
    throw new Error("هیچ مدیری در دیتابیس نیست و ADMIN_CODE هم تنظیم نشده است.");
  }
  console.warn("[bootstrap] هیچ مدیری ساخته نشد (ADMIN_CODE/ADMIN_USERNAME تنظیم نشده).");
}

// ───────────────────────── راه‌اندازی سرور ─────────────────────────
async function start() {
  try {
    await initDb();
    await bootstrapAdmin();
    const server = app.listen(config.port, () => {
      console.log(
        `\n🤖 سامانه انجمن رباتیک انرژی اتمی بندرعباس\n` +
          `   آدرس:   http://localhost:${config.port}\n` +
          `   پنل:    http://localhost:${config.port}/admin/login\n` +
          `   دیتابیس: ${driver}\n`
      );
    });

    const shutdown = async (signal) => {
      console.log(`\n[${signal}] در حال بستن سرور…`);
      server.close(async () => {
        await closeDb();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 8000).unref();
    };
    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (err) {
    console.error("❌ خطا در راه‌اندازی سرور:", err);
    process.exit(1);
  }
}

start();

module.exports = app;
