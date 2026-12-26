// src/middleware/auth.js — احراز هویت مدیر با JWT در کوکی httpOnly
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const config = require("../config");
const { db } = require("../db");
const { nowISO } = require("../utils/date");

const COOKIE_MAX_AGE = 12 * 60 * 60 * 1000; // ۱۲ ساعت

function issueToken(admin) {
  return jwt.sign(
    { sub: String(admin.id), username: admin.username, name: admin.full_name || "" },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

function setSession(res, admin) {
  const token = issueToken(admin);
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    secure: config.nodeEnv === "production",
    sameSite: "lax",
    maxAge: COOKIE_MAX_AGE,
    path: "/",
  });
}

function clearSession(res) {
  res.clearCookie(config.cookieName, { path: "/" });
}

/** کوکی را رمزگشایی و در صورت اعتبار، ادمین را روی req.admin می‌گذارد */
async function attachAdmin(req, res, next) {
  req.admin = null;
  try {
    const token = req.cookies?.[config.cookieName];
    if (!token) return next();
    const payload = jwt.verify(token, config.jwtSecret);
    const admin = await db.get("SELECT id, username, full_name FROM admins WHERE id = ?", [
      Number(payload.sub),
    ]);
    if (admin) req.admin = admin;
  } catch (_) {
    // توکن نامعتبر → بدون دسترسی ادامه می‌دهیم
  }
  next();
}

/** محافظت مسیرهای مدیریتی (API و صفحات) */
function requireAdmin(req, res, next) {
  if (req.admin) return next();
  if (req.path.startsWith("/api/")) {
    return res.status(401).json({ ok: false, error: "برای دسترسی باید وارد شوید" });
  }
  return res.redirect("/admin/login");
}

async function hashPassword(plain) {
  return bcrypt.hash(plain, 12);
}

async function verifyPassword(plain, hash) {
  try {
    return await bcrypt.compare(plain, hash);
  } catch (_) {
    return false;
  }
}

/** ثبت فعالیت مدیر در تاریخچه */
async function logActivity(req, action, entityType, entityId, summary) {
  try {
    await db.run(
      "INSERT INTO activity_logs (admin_id, action, entity_type, entity_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [req.admin ? req.admin.id : null, action, entityType || "", entityId || null, summary || "", nowISO()]
    );
  } catch (err) {
    console.error("[activity]", err.message);
  }
}

module.exports = {
  issueToken,
  setSession,
  clearSession,
  attachAdmin,
  requireAdmin,
  hashPassword,
  verifyPassword,
  logActivity,
};
