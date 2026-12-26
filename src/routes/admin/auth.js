// src/routes/admin/auth.js — ورود/خروج مدیر، پروفایل و تغییر رمز
const express = require("express");
const rateLimit = require("express-rate-limit");
const config = require("../../config");
const { db } = require("../../db");
const {
  setSession,
  clearSession,
  requireAdmin,
  hashPassword,
  verifyPassword,
  logActivity,
} = require("../../middleware/auth");
const { validate, str } = require("../../utils/validate");
const { nowISO } = require("../../utils/date");

const router = express.Router();

// جلوگیری از حمله Brute-force روی ورود
const loginLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { ok: false, error: "تلاش‌های ورود بیش از حد مجاز است؛ لطفاً ۱۰ دقیقه بعد دوباره تلاش کنید" },
});

// ورود فقط با «کد ورود» (بدون نام کاربری)
router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const body = validate(
      {
        code: (v) => str(v, { required: true, max: 64, label: "کد ورود" }),
      },
      req.body || {}
    );

    if (body.code !== String(config.adminCode)) {
      return res.status(401).json({ ok: false, error: "کد ورود نادرست است" });
    }

    // رکورد مدیر (برای نگهداری تاریخچه فعالیت و نشست)
    let admin = await db.get("SELECT * FROM admins ORDER BY id ASC LIMIT 1");
    if (!admin) {
      const hash = await hashPassword(config.adminCode);
      await db.run(
        "INSERT INTO admins (username, password_hash, full_name, created_at) VALUES (?, ?, ?, ?)",
        ["admin", hash, config.bootstrapAdmin.fullName || "مدیر انجمن", nowISO()]
      );
      admin = await db.get("SELECT * FROM admins ORDER BY id ASC LIMIT 1");
    }

    await db.run("UPDATE admins SET last_login_at = ? WHERE id = ?", [nowISO(), admin.id]);
    setSession(res, admin);
    req.admin = { id: admin.id, username: admin.username, full_name: admin.full_name };
    await logActivity(req, "login", "admin", admin.id, "ورود مدیر با کد ورود");

    res.json({
      ok: true,
      admin: { id: admin.id, username: admin.username, fullName: admin.full_name },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", async (req, res) => {
  if (req.admin) await logActivity(req, "logout", "admin", req.admin.id, "خروج از پنل");
  clearSession(res);
  res.json({ ok: true });
});

router.get("/me", requireAdmin, (req, res) => {
  res.json({
    ok: true,
    admin: { id: req.admin.id, username: req.admin.username, fullName: req.admin.full_name },
  });
});

router.post("/change-password", requireAdmin, async (req, res, next) => {
  try {
    const body = validate(
      {
        currentPassword: (v) => str(v, { required: true, max: 200, label: "رمز فعلی", trim: false }),
        newPassword: (v) => {
          const r = str(v, { required: true, min: 6, max: 200, label: "رمز جدید", trim: false });
          if (r.error) return r;
          if (r.value.length < 6) return { error: "رمز جدید باید حداقل ۶ کاراکتر باشد" };
          return r;
        },
      },
      req.body || {}
    );

    const admin = await db.get("SELECT * FROM admins WHERE id = ?", [req.admin.id]);
    if (!admin || !(await verifyPassword(body.currentPassword, admin.password_hash))) {
      return res.status(401).json({ ok: false, error: "رمز عبور فعلی نادرست است" });
    }

    await db.run("UPDATE admins SET password_hash = ? WHERE id = ?", [
      await hashPassword(body.newPassword),
      admin.id,
    ]);
    await logActivity(req, "change_password", "admin", admin.id, "تغییر رمز عبور مدیر");
    res.json({ ok: true, message: "رمز عبور با موفقیت تغییر کرد" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
