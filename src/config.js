// src/config.js — پیکربندی سراسری برنامه
require("dotenv").config();

const path = require("path");

const ROOT = path.join(__dirname, "..");

function bool(v, fallback = false) {
  if (v === undefined || v === null || v === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(v).toLowerCase());
}

const config = {
  root: ROOT,
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || "development",
  // اتصال دیتابیس: اگر DATABASE_URL ست شد از PostgreSQL (Neon) استفاده می‌شود
  databaseUrl: process.env.DATABASE_URL || "",
  pgSslMode: process.env.PGSSLMODE || "",
  jwtSecret: process.env.JWT_SECRET || "",
  cookieName: process.env.COOKIE_NAME || "rb_session",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "12h",
  // کد ورود مدیر (تنها راه ورود به پنل؛ بدون نام کاربری)
  adminCode: process.env.ADMIN_CODE || "139224",
  // حساب مدیر (فقط زمانی ساخته می‌شود که جدول admins خالی باشد)
  bootstrapAdmin: {
    username: process.env.ADMIN_USERNAME || "",
    password: process.env.ADMIN_PASSWORD || "",
    fullName: process.env.ADMIN_FULL_NAME || "مدیر انجمن",
  },
  // آدرس پایه سایت برای لینک‌های مطلق (سئو/شبکه‌های اجتماعی)
  siteUrl: (process.env.SITE_URL || "").replace(/\/+$/, ""),
  // Render پشت یک پروکسی است؛ باید عدد باشد (نه true) تا rate-limit درست IP واقعی را ببیند
  trustProxy: (() => {
    const raw = process.env.TRUST_PROXY;
    if (raw !== undefined && raw !== "") {
      const n = Number(raw);
      if (!Number.isNaN(n)) return n;
      return bool(raw, false) ? 1 : 0;
    }
    return (process.env.NODE_ENV || "development") === "production" ? 1 : 0;
  })(),
  logLevel: process.env.LOG_LEVEL || "info",
};

if (!config.jwtSecret) {
  if (config.nodeEnv === "production") {
    throw new Error("JWT_SECRET در محیط production تنظیم نشده است.");
  }
  // در توسعه محلی یک مقدار ثابت (نه امنیتی) استفاده می‌شود
  config.jwtSecret = "dev-only-secret-change-me";
}

module.exports = config;
