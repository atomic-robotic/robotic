// src/db/migrate.js — اجرای دستی اسکیمای دیتابیس (Migration خودکار)
const { initDb, closeDb, driver } = require("./index");

(async () => {
  try {
    console.log(`[migrate] دیتابیس: ${driver}`);
    await initDb();
    console.log("[migrate] ✅ اسکیما با موفقیت ساخته/به‌روزرسانی شد.");
    await closeDb();
    process.exit(0);
  } catch (err) {
    console.error("[migrate] ❌ خطا:", err);
    process.exit(1);
  }
})();
