/* ============================================================
   سایت استاتیک انجمن رباتیک — GitHub Pages (فرانت‌اند)
   داده‌ها از بک‌اند واقعی روی Render + Neon گرفته می‌شود.
   • شل سایت (هدر، انیمیشن «خط مونتاژ ربات»، فوتر) همین‌جا تزریق می‌شود
   • هر صفحه با data-page مشخص می‌شود و رندرکننده مخصوص خودش را دارد
   • تا داده‌ها نیاید، انیمیشن زیر هدر می‌ماند (بدون تار شدن صفحه)
   ============================================================ */
(function () {
  "use strict";

  var CFG = window.RB_CONFIG || {};
  var API = String(CFG.API_BASE || "https://robotic-sy4o.onrender.com/api").replace(/\/+$/, "");
  var ADMIN_URL = CFG.ADMIN_URL || "#";

  var PAGE = document.body.getAttribute("data-page") || "";
  var SITE = null;
  var STATS = null;
  var startedAt = Date.now();

  /* ───────────────── ابزارها ───────────────── */
  function faDigits(n) {
    return String(n).replace(/\d/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹"[Number(d)]; });
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var dtDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" });
  var dtDateTime = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });

  function fmtDate(v) {
    if (!v) return "—";
    var d = new Date(v);
    return isNaN(d.getTime()) ? "—" : dtDate.format(d);
  }
  function fmtDateTime(v) {
    if (!v) return "—";
    var d = new Date(v);
    return isNaN(d.getTime()) ? "—" : dtDateTime.format(d);
  }
  function relative(v) {
    if (!v) return "—";
    var d = new Date(v);
    if (isNaN(d.getTime())) return "—";
    var diff = Math.round((Date.now() - d.getTime()) / 1000);
    var abs = Math.abs(diff);
    var suffix = diff >= 0 ? "پیش" : "دیگر";
    var units = [[31536000, "سال"], [2592000, "ماه"], [86400, "روز"], [3600, "ساعت"], [60, "دقیقه"]];
    for (var i = 0; i < units.length; i++) {
      if (abs >= units[i][0]) return faDigits(Math.floor(abs / units[i][0])) + " " + units[i][1] + " " + suffix;
    }
    return "همین حالا";
  }

  function api(path, opts) {
    return fetch(API + path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || data.ok === false) {
          var e = new Error(data.error || "خطای سرور (" + res.status + ")");
          e.status = res.status;
          throw e;
        }
        return data;
      });
    });
  }

  function post(path, body) {
    return api(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  /* ───────────────── صفحه انتظار «خط مونتاژ ربات» ───────────────── */
  var Boot = (function () {
    var TOTAL = 60;
    var screenEl, secondsEl, progressEl, statusEl, titleEl, barEl, retryEl;
    var remaining = TOTAL, timerId = null, statusId = null, hidden = false;
    var statusIndex = 0;
    var STATUS_LINES = [
      "برقراری ارتباط امن با سرور انجمن…",
      "خواندن اطلاعات مسابقات از دیتابیس…",
      "مونتاژ بخش‌های سایت توسط بازوی رباتیک…",
      "آماده‌سازی تالار افتخارات و نتایج…",
      "بیدار کردن سرور انجمن (در صورت استراحت)…",
      "تقریباً آماده است؛ لطفاً چند لحظه صبر کنید…",
    ];

    function setRing(ratio) {
      if (!progressEl) return;
      var C = 326.7;
      progressEl.style.strokeDashoffset = String(C * Math.min(1, Math.max(0, ratio)));
    }
    function tick() {
      remaining -= 1;
      if (remaining < 0) remaining = 0;
      if (secondsEl) secondsEl.textContent = faDigits(remaining);
      setRing(1 - remaining / TOTAL);
      if (barEl) barEl.style.width = ((TOTAL - remaining) / TOTAL) * 100 + "%";
      if (remaining <= 0) {
        clearInterval(timerId);
        if (titleEl) titleEl.textContent = "سرور هنوز بیدار نشده است";
        if (statusEl) statusEl.textContent = "شاید سرور در حال راه‌اندازی مجدد باشد. دکمه زیر را بزنید تا دوباره تلاش کنیم.";
        if (retryEl) retryEl.hidden = false;
      }
    }
    function rotateStatus() {
      statusIndex = (statusIndex + 1) % STATUS_LINES.length;
      if (statusEl) statusEl.textContent = STATUS_LINES[statusIndex];
    }
    function hide() {
      if (hidden || !screenEl) return;
      hidden = true;
      clearInterval(timerId);
      clearInterval(statusId);
      setRing(1);
      screenEl.classList.add("is-hidden");
      document.body.classList.remove("is-booting");
      setTimeout(function () {
        if (screenEl && screenEl.parentNode) screenEl.parentNode.removeChild(screenEl);
      }, 700);
    }
    function fail(message) {
      clearInterval(statusId);
      if (titleEl) titleEl.textContent = "ارتباط با سرور برقرار نشد";
      if (statusEl) statusEl.textContent = message || "اینترنت یا وضعیت سرور را بررسی کنید و دوباره تلاش کنید.";
      if (retryEl) retryEl.hidden = false;
    }
    function init() {
      screenEl = document.getElementById("bootScreen");
      if (!screenEl) return;
      secondsEl = document.getElementById("bootSeconds");
      progressEl = document.getElementById("bootProgress");
      statusEl = document.getElementById("bootStatus");
      titleEl = document.getElementById("bootTitle");
      barEl = document.getElementById("bootBar");
      retryEl = document.getElementById("bootRetry");
      setRing(0);
      if (secondsEl) secondsEl.textContent = faDigits(TOTAL);
      timerId = setInterval(tick, 1000);
      statusId = setInterval(rotateStatus, 3600);
      if (retryEl) {
        retryEl.addEventListener("click", function () {
          retryEl.disabled = true;
          retryEl.textContent = "در حال تلاش دوباره…";
          location.reload();
        });
      }
    }
    return { init: init, hide: hide, fail: fail };
  })();

  function finishBoot() {
    var elapsed = Date.now() - startedAt;
    setTimeout(Boot.hide, Math.max(0, 1400 - elapsed));
  }

  /* ───────────────── شل سایت: هدر / انیمیشن / فوتر ───────────────── */
  var NAV = [
    ["home", "index.html", "خانه"],
    ["contests", "contests.html", "مسابقات"],
    ["honors", "honors.html", "تالار افتخارات"],
    ["students", "students.html", "دانش‌آموزان"],
    ["register", "register.html", "ثبت‌نام"],
    ["news", "news.html", "اطلاعیه‌ها"],
    ["about", "about.html", "درباره انجمن"],
  ];
  var NAV_ALIAS = { contest: "contests", newsItem: "news", student: "students" };

  function brandMarkSVG(size) {
    return (
      '<span class="brand-mark" aria-hidden="true">' +
      '<svg viewBox="0 0 64 64" width="' + size + '" height="' + size + '" fill="none">' +
      '<circle cx="32" cy="28" r="13" stroke="url(#g1)" stroke-width="4"/>' +
      '<circle cx="32" cy="28" r="4.5" fill="var(--c2)"/>' +
      '<path d="M32 41v8M21 49h22" stroke="var(--c1)" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M19 20l-6-4M45 20l6-4" stroke="var(--c1)" stroke-width="3.5" stroke-linecap="round"/>' +
      '<defs><linearGradient id="g1" x1="19" y1="15" x2="45" y2="41">' +
      '<stop stop-color="var(--c1)"/><stop offset="1" stop-color="var(--c2)"/></linearGradient></defs>' +
      "</svg></span>"
    );
  }

  function headerHTML() {
    var active = NAV_ALIAS[PAGE] || PAGE;
    var links = NAV.map(function (n) {
      return '<a href="' + n[1] + '" class="' + (active === n[0] ? "is-active" : "") + '">' + n[2] + "</a>";
    }).join("");
    links += '<a href="' + esc(ADMIN_URL) + '" class="nav-admin-link">ورود مدیر</a>';
    return (
      '<header class="site-header" id="siteHeader"><div class="container header-inner">' +
      '<a class="brand" href="index.html" aria-label="انجمن رباتیک">' +
      brandMarkSVG(34) +
      '<span class="brand-text"><strong>انجمن رباتیک</strong><small>انرژی اتمی بندرعباس</small></span></a>' +
      '<nav class="main-nav" id="mainNav" aria-label="منوی اصلی">' + links + "</nav>" +
      '<div class="header-actions">' +
      '<a class="btn btn-primary btn-sm admin-link" href="register.html">ثبت‌نام دانش‌آموز</a>' +
      '<a class="btn btn-ghost btn-sm admin-link" href="' + esc(ADMIN_URL) + '" title="پنل مدیریت">ورود مدیر</a>' +
      '<button class="nav-toggle" id="navToggle" aria-label="منو" aria-expanded="false"><span></span><span></span><span></span></button>' +
      "</div></div></header>"
    );
  }

  function splashHTML() {
    return (
      '<div class="boot-screen" id="bootScreen" role="status" aria-live="polite"><div class="boot-inner">' +
      '<div class="boot-scene" aria-hidden="true">' +
      '<svg viewBox="0 0 260 220" width="300" height="254">' +
      '<defs>' +
      '<linearGradient id="bkGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--c1)"/><stop offset="100%" stop-color="var(--c2)"/></linearGradient>' +
      '<linearGradient id="bkWeld" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--c1)" stop-opacity=".9"/><stop offset="100%" stop-color="var(--c2)" stop-opacity="0"/></linearGradient>' +
      '<filter id="bkGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      "</defs>" +
      '<line class="bk-rail" x1="14" y1="24" x2="246" y2="24"/>' +
      '<g class="bk-rail-marks">' +
      '<rect x="30" y="20" width="2" height="8"/><rect x="70" y="20" width="2" height="8"/><rect x="110" y="20" width="2" height="8"/>' +
      '<rect x="150" y="20" width="2" height="8"/><rect x="190" y="20" width="2" height="8"/><rect x="230" y="20" width="2" height="8"/>' +
      "</g>" +
      '<g transform="translate(130,34)"><g class="bk-rig">' +
      '<rect x="-17" y="-11" width="34" height="16" rx="5" fill="#111c31" stroke="url(#bkGrad)" stroke-width="2"/>' +
      '<circle class="bk-rig-led" cx="0" cy="-3" r="2.6" fill="var(--c1)"/>' +
      '<path d="M-9 5 v5 M9 5 v5" stroke="#334155" stroke-width="2" stroke-linecap="round"/>' +
      '<rect class="bk-weld" x="-2" y="4" width="4" height="60" rx="2" fill="url(#bkWeld)"/>' +
      '<rect class="bk-arm-line" x="-3.5" y="4" width="7" height="60" rx="3.5" fill="#16233b" stroke="url(#bkGrad)" stroke-width="2"/>' +
      '<g class="bk-gripper">' +
      '<path d="M-11 0 v11 M11 0 v11" stroke="url(#bkGrad)" stroke-width="3.5" stroke-linecap="round" fill="none"/>' +
      '<g class="bk-held"><g transform="translate(0,25)">' +
      '<rect x="-22" y="-15" width="44" height="30" rx="9" fill="#0d1526" stroke="url(#bkGrad)" stroke-width="2.5"/>' +
      '<circle cx="-9" cy="0" r="4" fill="var(--c1)"/><circle cx="9" cy="0" r="4" fill="var(--c1)"/>' +
      '<path d="M0 -15 v-8" stroke="var(--c1)" stroke-width="2.5"/><circle cx="0" cy="-25" r="3" fill="var(--c2)"/>' +
      "</g></g></g></g></g>" +
      '<g transform="translate(130,104)"><g class="bk-sparks">' +
      '<path d="M0 0 L-16 -12 M0 0 L16 -12 M0 0 L-13 10 M0 0 L13 10 M0 0 L0 -18 M0 0 L0 14" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
      '<circle r="5" fill="#fff" opacity=".9"/></g></g>' +
      '<g class="bk-robot">' +
      '<rect x="66" y="196" width="128" height="9" rx="4.5" fill="#111c31" stroke="#334155" stroke-width="1.5"/>' +
      '<path class="bk-belt" d="M72 200.5 H188" stroke="var(--c1)" stroke-width="2.5" stroke-dasharray="8 10" stroke-linecap="round" opacity=".75"/>' +
      '<rect x="114" y="176" width="9" height="21" rx="3" fill="#16233b" stroke="#334155" stroke-width="1.5"/>' +
      '<rect x="137" y="176" width="9" height="21" rx="3" fill="#16233b" stroke="#334155" stroke-width="1.5"/>' +
      '<g class="bk-arms">' +
      '<path d="M104 150 L86 160 L89 176" fill="none" stroke="url(#bkGrad)" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M156 150 L174 160 L171 176" fill="none" stroke="url(#bkGrad)" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
      "</g>" +
      '<rect x="104" y="140" width="52" height="38" rx="11" fill="#0d1526" stroke="url(#bkGrad)" stroke-width="2.5"/>' +
      '<rect x="115" y="150" width="30" height="13" rx="3.5" fill="#0a1424" stroke="#1e3a5f" stroke-width="1.5"/>' +
      '<rect class="bk-chest" x="117.5" y="152.5" width="9" height="8" rx="2" fill="var(--c2)"/>' +
      '<circle cx="110" cy="170" r="2" fill="var(--c1)"/><circle cx="150" cy="170" r="2" fill="var(--c1)"/>' +
      '<g class="bk-head">' +
      '<rect x="108" y="108" width="44" height="30" rx="9" fill="#0d1526" stroke="url(#bkGrad)" stroke-width="2.5"/>' +
      '<g class="bk-eyes"><circle cx="121" cy="122" r="4.4" fill="var(--c1)"/><circle cx="139" cy="122" r="4.4" fill="var(--c1)"/></g>' +
      '<path d="M130 108 v-9" stroke="var(--c1)" stroke-width="2.5" stroke-linecap="round"/>' +
      '<circle class="bk-antenna" cx="130" cy="96" r="3.6" fill="var(--c2)"/>' +
      "</g></g></svg>" +
      '<div class="boot-ring"><svg viewBox="0 0 120 120" width="118" height="118">' +
      '<circle cx="60" cy="60" r="52" fill="none" stroke="#16233b" stroke-width="7"/>' +
      '<circle id="bootProgress" cx="60" cy="60" r="52" fill="none" stroke="url(#bkGradRing)" stroke-width="7" stroke-linecap="round" stroke-dasharray="326.7" stroke-dashoffset="326.7" transform="rotate(-90 60 60)"/>' +
      '<defs><linearGradient id="bkGradRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--c1)"/><stop offset="100%" stop-color="var(--c2)"/></linearGradient></defs>' +
      '</svg><div class="boot-count"><b id="bootSeconds">۶۰</b><span>ثانیه</span></div></div>' +
      "</div>" +
      '<div class="boot-text">' +
      '<div class="boot-badge">🔧 خط مونتاژ ربات انجمن</div>' +
      '<h2 id="bootTitle">در حال برقراری ارتباط با سرور انجمن…</h2>' +
      '<p id="bootStatus">اگر سرور در حالت استراحت باشد، بیدار شدن آن ممکن است تا ۳۰ ثانیه طول بکشد.</p>' +
      '<div class="boot-bar"><span id="bootBar"></span></div>' +
      '<button class="btn btn-primary" id="bootRetry" hidden>تلاش دوباره</button>' +
      "</div></div></div>"
    );
  }

  function footerHTML() {
    var quick = [
      ["contests.html", "مسابقات انجمن"],
      ["contests.html?status=active", "مسابقات فعال"],
      ["honors.html", "تالار افتخارات"],
      ["students.html", "فهرست دانش‌آموزان"],
      ["register.html", "ثبت‌نام دانش‌آموز"],
    ].map(function (l) { return '<a href="' + l[0] + '">' + l[1] + "</a>"; }).join("");

    return (
      '<footer class="site-footer"><div class="container footer-grid">' +
      '<div class="footer-col footer-about">' +
      '<div class="footer-brand"><span class="brand-mark" aria-hidden="true">🤖</span><strong id="footName">انجمن رباتیک انرژی اتمی بندرعباس</strong></div>' +
      '<p id="footTagline"></p>' +
      '<div class="footer-stats">' +
      '<div class="mini-stat"><b id="footActive">—</b><span>مسابقه فعال</span></div>' +
      '<div class="mini-stat"><b id="footContests">—</b><span>کل مسابقات</span></div>' +
      '<div class="mini-stat"><b id="footParticipants">—</b><span>شرکت‌کننده</span></div>' +
      '<div class="mini-stat"><b id="footHonors">—</b><span>افتخار ثبت‌شده</span></div>' +
      "</div></div>" +
      '<div class="footer-col"><h4>دسترسی سریع</h4>' + quick + "</div>" +
      '<div class="footer-col"><h4>ارتباط با انجمن</h4>' +
      '<p class="footer-line" id="footAddress" hidden></p>' +
      '<p class="footer-line" id="footHours" hidden></p>' +
      '<p class="footer-line" id="footPhone" hidden></p>' +
      '<p class="footer-line" id="footEmail" hidden></p>' +
      "</div></div>" +
      '<div class="footer-bottom"><div class="container">' +
      "<span>© " + faDigits(new Date().getFullYear()) + " انجمن رباتیک انرژی اتمی بندرعباس</span>" +
      '<a href="' + esc(ADMIN_URL) + '">پنل مدیریت</a>' +
      "</div></div></footer>"
    );
  }

  function fillShell() {
    var s = (SITE && SITE.settings) || {};
    if (s.site_name) {
      var fn = document.getElementById("footName");
      if (fn) fn.textContent = s.site_name;
    }
    if (s.site_tagline) {
      var ft = document.getElementById("footTagline");
      if (ft) ft.textContent = s.site_tagline;
    }
    function line(id, prefix, val) {
      var el = document.getElementById(id);
      if (el && val) { el.textContent = prefix + " " + val; el.hidden = false; }
    }
    line("footAddress", "📍", s.contact_address);
    line("footHours", "🕐", s.contact_hours);
    line("footPhone", "📞", s.contact_phone);
    line("footEmail", "✉️", s.contact_email);

    if (STATS) {
      var map = {
        footActive: STATS.activeContests,
        footContests: STATS.contests,
        footParticipants: STATS.participants,
        footHonors: STATS.honors,
      };
      Object.keys(map).forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.textContent = faDigits(map[id]);
      });
    }
  }

  /* ───────────────── تکه‌های مشترک رندر ───────────────── */
  var STATUS_MAP = {
    active: { label: "فعال", cls: "is-active" },
    ended: { label: "پایان‌یافته", cls: "is-ended" },
    cancelled: { label: "لغوشده", cls: "is-cancelled" },
    draft: { label: "پیش‌نویس", cls: "is-draft" },
  };
  var MEDAL_NAMES = { gold: "رتبه اول", silver: "رتبه دوم", bronze: "رتبه سوم", honorable: "شایسته تقدیر", custom: "تقدیر ویژه" };
  function medalEmoji(m) { return m === "gold" ? "🥇" : m === "silver" ? "🥈" : m === "bronze" ? "🥉" : "🏅"; }
  function statusOf(c) {
    var s = c.publicStatus || c.status;
    return STATUS_MAP[s] || STATUS_MAP.draft;
  }

  function contestCard(c) {
    var st = statusOf(c);
    var href = "contest.html?slug=" + encodeURIComponent(c.slug);
    var meta = "";
    if (c.startsAt) meta += '<span class="meta-item" title="زمان شروع">🗓️ <time datetime="' + esc(c.startsAt) + '">' + fmtDate(c.startsAt) + "</time></span>";
    if (c.endsAt) meta += '<span class="meta-item" title="مهلت پایان">⏳ <time datetime="' + esc(c.endsAt) + '">' + fmtDate(c.endsAt) + "</time></span>";
    meta += '<span class="meta-item">👥 ' + faDigits(c.participantCount || 0) + " شرکت‌کننده</span>";
    if (c.location) meta += '<span class="meta-item">📍 ' + esc(c.location) + "</span>";
    return (
      '<article class="contest-card ' + st.cls + '">' +
      '<div class="contest-card-top"><span class="badge badge-status ' + st.cls + '">' + st.label + "</span>" +
      '<span class="chip">' + esc(c.category || "") + "</span></div>" +
      '<h3 class="contest-title"><a href="' + href + '">' + esc(c.title) + "</a></h3>" +
      (c.summary ? '<p class="contest-summary">' + esc(c.summary) + "</p>" : "") +
      '<div class="contest-meta">' + meta + "</div>" +
      '<div class="contest-card-actions">' +
      '<a class="btn btn-primary btn-sm" href="' + href + '">جزئیات و قوانین</a>' +
      (c.status === "ended" ? '<a class="btn btn-ghost btn-sm" href="' + href + '#results">مشاهده نتایج</a>' : "") +
      "</div></article>"
    );
  }

  function emptyState(icon, text, extra) {
    return '<div class="empty-state"><div class="empty-icon">' + icon + "</div><p>" + text + "</p>" + (extra || "") + "</div>";
  }

  function pageHero(crumbs, title, desc, extra) {
    var c = crumbs.map(function (x, i) {
      return i < crumbs.length - 1
        ? '<a href="' + x[0] + '">' + esc(x[1]) + "</a> <span>/</span> "
        : "<span>" + esc(x[1]) + "</span>";
    }).join("");
    return (
      '<section class="page-hero"><div class="container">' +
      '<nav class="breadcrumbs" aria-label="مسیر">' + c + "</nav>" +
      "<h1>" + title + "</h1>" +
      (desc ? "<p>" + desc + "</p>" : "") +
      (extra || "") +
      "</div></section>"
    );
  }

  /* ───────────────── رندرکننده صفحه اصلی ───────────────── */
  function renderHome() {
    return shellP.then(function () {
      return Promise.all([
        api("/contests?status=active"),
        api("/contests?status=ended"),
        api("/announcements"),
        api("/honors"),
      ]);
    }).then(function (r) {
      var active = r[0].items || [];
      var ended = r[1].items || [];
      var anns = r[2].items || [];
      var honors = r[3];
      var recentHonors = (honors.items || []).slice(0, 6);
      var topStudents = (honors.topStudents || []).slice(0, 3);
      var s = (SITE && SITE.settings) || {};
      var siteName = s.site_name || "انجمن رباتیک انرژی اتمی بندرعباس";

      var html = "";

      /* Hero */
      html +=
        '<section class="hero"><div class="container hero-inner"><div class="hero-content">' +
        '<span class="eyebrow">✦ پرتال رسمی مسابقات دانش‌آموزی</span>' +
        "<h1>آینده را با <span class=\"grad-text\">رباتیک</span> و <span class=\"grad-text\">هوش مصنوعی</span> بسازیم</h1>" +
        '<div class="site-credit">ساخته شده با عشق توسط <b>بهراد</b> <span class="credit-heart">❤</span> <b>سعید</b></div>' +
        '<p class="hero-lead">در چالش‌های علمی <strong>' + esc(siteName) + "</strong> شرکت کنید، " +
        "سوابق حضور خود را دنبال کنید و نتایج داوری را با شناسه اختصاصی مشاهده نمایید.</p>" +
        '<div class="hero-actions">' +
        '<a class="btn btn-primary btn-lg" href="contests.html?status=active">مشاهده مسابقات فعال</a>' +
        '<a class="btn btn-ghost btn-lg" href="honors.html">🏆 تالار افتخارات</a></div>' +
        '<div class="hero-stats" aria-label="آمار زنده سامانه">' +
        statBox(STATS.activeContests, "مسابقه فعال") +
        statBox(STATS.contests, "کل مسابقات") +
        statBox(STATS.participants, "شرکت‌کننده") +
        statBox(STATS.students, "دانش‌آموز عضو") +
        statBox(STATS.honors, "افتخار ثبت‌شده") +
        "</div></div>" +
        '<div class="hero-visual" aria-hidden="true">' +
        '<div class="orbit orbit-1"></div><div class="orbit orbit-2"></div><div class="orbit orbit-3"></div>' +
        '<div class="hero-core"><svg viewBox="0 0 64 64" width="88" height="88" fill="none">' +
        '<circle cx="32" cy="28" r="13" stroke="url(#hg)" stroke-width="4"/>' +
        '<circle cx="32" cy="28" r="4.5" fill="var(--c2)"/>' +
        '<path d="M32 41v8M21 49h22" stroke="var(--c1)" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M19 20l-6-4M45 20l6-4" stroke="var(--c1)" stroke-width="3.5" stroke-linecap="round"/>' +
        '<defs><linearGradient id="hg" x1="19" y1="15" x2="45" y2="41">' +
        '<stop stop-color="var(--c1)"/><stop offset="1" stop-color="var(--c2)"/></linearGradient></defs></svg></div>' +
        '<div class="float-chip chip-1">⚙️ مکانیک و سنسور</div>' +
        '<div class="float-chip chip-2">🧠 هوش مصنوعی</div>' +
        '<div class="float-chip chip-3">🤖 مسیریاب و امدادگر</div>' +
        '<div class="float-chip chip-4">📈 رتبه و امتیاز</div>' +
        "</div></div></section>";

      /* قابلیت‌ها */
      html +=
        '<section class="section"><div class="container">' +
        '<div class="section-head"><h2>رقابت و نوآوری</h2><p>آنچه سامانه انجمن در اختیار دانش‌آموزان و خانواده‌ها قرار می‌دهد</p></div>' +
        '<div class="feature-grid">' +
        feature("🛠️", "i-cyan", "طراحی و ساخت ربات", "مکانیک، سنسورها و ربات‌های مسیریاب و امدادگر با محوریت حل مسئله واقعی") +
        feature("🧠", "i-violet", "هوش مصنوعی و پایتون", "الگوریتم‌های هوشمند، بینایی ماشین و پردازش تصویر در سطح دانش‌آموزی") +
        feature("⚖️", "i-amber", "داوری شفاف", "ثبت رتبه، امتیاز و وضعیت حضور هر شرکت‌کننده با سوابق قابل پیگیری") +
        feature("🏆", "i-green", "معرفی برگزیدگان", "ثبت افتخارات دانش‌آموزان برتر بندرعباس در تالار افتخارات انجمن") +
        "</div></div></section>";

      /* مسابقات */
      html += '<section class="section section-alt" id="competitions"><div class="container">';
      html +=
        '<div class="section-head row"><div><h2>مسابقات انجمن رباتیک</h2><p>چالش‌های در حال برگزاری و رویدادهای پایان‌یافته</p></div>' +
        '<a class="btn btn-ghost" href="contests.html">مشاهده همه مسابقات</a></div>';
      if (active.length) {
        html += '<div class="sub-head"><span class="dot dot-live"></span> مسابقات فعال (' + faDigits(active.length) + ")</div>";
        html += '<div class="contest-grid">' + active.map(contestCard).join("") + "</div>";
      } else {
        html += emptyState("📡", "در حال حاضر مسابقه فعالی ثبت نشده است.",
          '<a class="btn btn-ghost btn-sm" href="contests.html">مشاهده مسابقات پایان‌یافته</a>');
      }
      if (ended.length) {
        html += '<div class="sub-head" style="margin-top:2.2rem"><span class="dot"></span> مسابقات پایان‌یافته (' + faDigits(ended.length) + ")</div>";
        html += '<div class="contest-grid">' + ended.slice(0, 4).map(contestCard).join("") + "</div>";
      }
      html += "</div></section>";

      /* افتخارات */
      html += '<section class="section" id="winners"><div class="container">';
      html +=
        '<div class="section-head row"><div><h2>تالار افتخارات</h2><p>نفرات برتر و برگزیدگان مسابقات انجمن</p></div>' +
        '<a class="btn btn-ghost" href="honors.html">مشاهده همه</a></div>';
      if (recentHonors.length) {
        html += '<div class="honor-strip">' + recentHonors.map(function (h) {
          var name = (h.student && h.student.name) || "";
          return (
            '<div class="honor-chip medal-' + esc(h.medal || "") + '">' +
            '<span class="medal-emoji">' + medalEmoji(h.medal) + "</span>" +
            "<div><strong>" + esc(name) + "</strong><small>" + esc(h.title || "") + "</small></div></div>"
          );
        }).join("") + "</div>";
      }
      if (topStudents.length) {
        html += '<div class="podium-grid">' + topStudents.map(function (s2, i) {
          var initial = (s2.name || "؟").charAt(0);
          return (
            '<div class="podium podium-' + (i + 1) + '">' +
            '<div class="podium-rank">' + ["🥇", "🥈", "🥉"][i] + "</div>" +
            '<div class="podium-avatar">' + esc(initial) + "</div>" +
            "<h4>" + esc(s2.name) + "</h4>" +
            '<p class="podium-school">' + esc(s2.school || "—") + "</p>" +
            '<div class="podium-stats"><span><b>' + faDigits(s2.total) + "</b> مسابقه</span>" +
            "<span><b>" + faDigits(s2.honors) + "</b> افتخار</span></div>" +
            (s2.code ? '<a class="btn btn-ghost btn-sm" href="student.html?code=' + encodeURIComponent(s2.code) + '">پروفایل</a>' : "") +
            "</div>"
          );
        }).join("") + "</div>";
      } else {
        html += emptyState("🏅", "افتخارات دانش‌آموزان پس از پایان داوری مسابقات در این بخش منتشر می‌شود.");
      }
      html += "</div></section>";

      /* مهندسان ماه */
      var engTech = SITE.engTech, engActive = SITE.engActive;
      if (engTech || engActive) {
        html += '<section class="section" id="engineers"><div class="container">';
        html += '<div class="section-head row"><div><h2>مهندسان ماه</h2><p>معرفی دانش‌آموزان برگزیدهٔ این ماه توسط مدیر انجمن</p></div></div>';
        html += '<div class="engineer-grid">';
        if (engTech) html += engineerCard("🔧 فنی‌ترین مهندس ماه", engTech);
        if (engActive) html += engineerCard("⚡ فعال‌ترین مهندس ماه", engActive);
        html += "</div></div></section>";
      }

      /* اطلاعیه‌ها + راهنما */
      html += '<section class="section section-alt"><div class="container two-col"><div>';
      html +=
        '<div class="section-head row"><div><h2>آخرین اطلاعیه‌ها</h2><p>خبرها و اعلامیه‌های رسمی انجمن</p></div>' +
        '<a class="btn btn-ghost btn-sm" href="news.html">همه اطلاعیه‌ها</a></div>';
      if (anns.length) {
        html += '<div class="news-list">' + anns.slice(0, 4).map(function (a) {
          var body = String(a.body || "");
          return (
            '<a class="news-item" href="news-item.html?slug=' + encodeURIComponent(a.slug) + '">' +
            '<div class="news-item-head">' +
            (a.pinned ? '<span class="pin">📌 سنجاق‌شده</span>' : "") +
            '<time datetime="' + esc(a.publishedAt || "") + '">' + esc(a.publishedAtLabel || fmtDate(a.publishedAt)) + "</time></div>" +
            "<h3>" + esc(a.title) + "</h3>" +
            "<p>" + esc(body.length > 140 ? body.slice(0, 140).trim() + "…" : body) + "</p>" +
            '<span class="read-more">ادامه مطلب →</span></a>'
          );
        }).join("") + "</div>";
      } else {
        html += emptyState("📢", "هنوز اطلاعیه‌ای منتشر نشده است.");
      }
      html += "</div>";
      html +=
        '<div class="guide-card"><h3>راهنمای شرکت در مسابقات</h3><ol class="guide-steps">' +
        guideStep("۱", "انتخاب مسابقه", 'از بخش <a href="contests.html?status=active">مسابقات فعال</a> چالش مورد نظر خود را انتخاب کنید.') +
        guideStep("۲", "مطالعه قوانین", "توضیحات، زمان‌بندی و شرایط شرکت را در صفحه اختصاصی مسابقه با دقت بخوانید.") +
        guideStep("۳", "ثبت‌نام و حضور", 'ثبت‌نام شرکت‌کنندگان در <a href="register.html">صفحه ثبت‌نام</a> انجام می‌شود؛ با شناسه اختصاصی خود پیگیری کنید.') +
        guideStep("۴", "مشاهده نتایج", "رتبه‌ها و امتیازها پس از پایان داوری در صفحه مسابقه و تالار افتخارات منتشر می‌شود.") +
        "</ol>" +
        '<div class="guide-cta"><a class="btn btn-primary" href="contests.html">شروع کنید</a>' +
        '<a class="btn btn-ghost" href="students.html">پیگیری سوابق</a></div></div>';
      html += "</div></section>";

      return html;
    });
  }

  function statBox(v, label) {
    return '<div class="stat"><b data-countup="' + Number(v || 0) + '">۰</b><span>' + label + "</span></div>";
  }
  function feature(icon, cls, title, text) {
    return '<div class="feature-card"><div class="feature-icon ' + cls + '">' + icon + "</div><h3>" + title + "</h3><p>" + text + "</p></div>";
  }
  function guideStep(num, title, text) {
    return '<li><span class="step-num">' + num + "</span><div><b>" + title + "</b><p>" + text + "</p></div></li>";
  }
  function engineerCard(tag, e) {
    return (
      '<article class="engineer-card"><span class="engineer-tag">' + tag + "</span>" +
      '<div class="engineer-head"><div class="engineer-photo">' +
      (e.photo ? '<img src="' + esc(e.photo) + '" alt="' + esc(e.name) + '">' : "<span>" + esc((e.name || "؟").charAt(0)) + "</span>") +
      "</div><div><h3>" + esc(e.name) + '</h3><p class="muted">🏫 ' + esc(e.school || "—") + " · 📚 " + esc(e.grade || "—") + "</p></div></div>" +
      (e.note ? '<p class="engineer-note">' + esc(e.note) + "</p>" : "") +
      (e.code ? '<a class="btn btn-ghost btn-sm" href="student.html?code=' + encodeURIComponent(e.code) + '">پروفایل</a>' : "") +
      "</article>"
    );
  }

  /* ───────────────── فهرست مسابقات ───────────────── */
  function renderContests() {
    var params = new URLSearchParams(location.search);
    var status = params.get("status") || "";
    return api("/contests" + (status ? "?status=" + encodeURIComponent(status) : "")).then(function (d) {
      var items = d.items || [];
      var active = items.filter(function (c) { return (c.publicStatus || c.status) === "active"; });
      var others = items.filter(function (c) { return (c.publicStatus || c.status) !== "active"; });

      var tabs = [["", "همه"], ["active", "فعال"], ["ended", "پایان‌یافته"], ["cancelled", "لغوشده"]].map(function (t) {
        return '<a href="contests.html' + (t[0] ? "?status=" + t[0] : "") + '" class="' + (status === t[0] ? "is-active" : "") + '">' + t[1] + "</a>";
      }).join("");
      var filterBar = '<form class="filter-bar"><div class="segmented" role="tablist">' + tabs + "</div></form>";

      var html = pageHero([["index.html", "خانه"], ["contests.html", "مسابقات"]],
        "مسابقات انجمن رباتیک",
        "چالش‌های دانش‌آموزی در حوزه رباتیک، هوش مصنوعی و مهندسی",
        filterBar);

      html += '<section class="section"><div class="container">';
      if (active.length) {
        html += '<div class="sub-head"><span class="dot dot-live"></span> مسابقات فعال (' + faDigits(active.length) + ")</div>";
        html += '<div class="contest-grid">' + active.map(contestCard).join("") + "</div>";
      }
      if (others.length) {
        html += '<div class="sub-head" style="margin-top:2.4rem"><span class="dot"></span> سایر مسابقات (' + faDigits(others.length) + ")</div>";
        html += '<div class="contest-grid">' + others.map(contestCard).join("") + "</div>";
      }
      if (!active.length && !others.length) {
        html += emptyState("🔍", "هیچ مسابقه‌ای با این فیلتر پیدا نشد.",
          '<a class="btn btn-ghost btn-sm" href="contests.html">نمایش همه مسابقات</a>');
      }
      html += "</div></section>";
      return html;
    });
  }

  /* ───────────────── صفحه اختصاصی مسابقه ───────────────── */
  function renderContest() {
    var slug = new URLSearchParams(location.search).get("slug") || "";
    if (!slug) return Promise.resolve(notFoundPage("مسابقه یافت نشد"));

    return api("/contests/" + encodeURIComponent(slug)).then(function (d) {
      var c = d.contest;
      var st = statusOf(c);
      var statusLabel = { active: "مسابقه فعال", ended: "پایان‌یافته", cancelled: "لغوشده", draft: "پیش‌نویس" }[st.cls.replace("is-", "")] || st.label;
      document.title = c.title + " | انجمن رباتیک انرژی اتمی بندرعباس";

      var sections = [];
      if (c.description) sections.push({ id: "about", title: "توضیحات مسابقه", body: c.description });
      if (c.rules) sections.push({ id: "rules", title: "قوانین و شرایط شرکت", body: c.rules });
      if (c.schedule) sections.push({ id: "schedule", title: "زمان‌بندی", body: c.schedule });

      var facts =
        '<aside class="contest-facts">' +
        '<div class="fact"><span>زمان شروع</span><b><time datetime="' + esc(c.startsAt || "") + '">' + fmtDateTime(c.startsAt) + "</time></b></div>" +
        '<div class="fact"><span>مهلت پایان</span><b><time datetime="' + esc(c.endsAt || "") + '">' + fmtDateTime(c.endsAt) + "</time></b></div>" +
        '<div class="fact"><span>تعداد شرکت‌کنندگان</span><b>' + faDigits(c.participantCount || 0) + " نفر</b></div>" +
        (c.location ? '<div class="fact"><span>مکان برگزاری</span><b>' + esc(c.location) + "</b></div>" : "") +
        "</aside>";

      var hero =
        '<section class="page-hero contest-hero"><div class="container">' +
        '<nav class="breadcrumbs" aria-label="مسیر"><a href="index.html">خانه</a> <span>/</span> ' +
        '<a href="contests.html">مسابقات</a> <span>/</span> <span>' + esc(c.title) + "</span></nav>" +
        '<div class="contest-hero-main"><div><div class="badge-row">' +
        '<span class="badge badge-status ' + st.cls + '">' + statusLabel + "</span>" +
        '<span class="chip">' + esc(c.category || "") + "</span>" +
        (c.difficulty ? '<span class="chip">سطح: ' + esc(c.difficulty) + "</span>" : "") +
        "</div><h1>" + esc(c.title) + "</h1>" +
        (c.summary ? '<p class="hero-lead">' + esc(c.summary) + "</p>" : "") +
        "</div>" + facts + "</div>";
      if (sections.length || d.resultsPublished) {
        hero += '<nav class="anchor-nav" aria-label="بخش‌های صفحه">';
        sections.forEach(function (s) { hero += '<a href="#' + s.id + '">' + s.title + "</a>"; });
        if (d.resultsPublished) hero += '<a href="#results">نتایج مسابقه</a>';
        hero += "</nav>";
      }
      hero += "</div></section>";

      var body = '<section class="section"><div class="container content-narrow">';
      if (sections.length) {
        sections.forEach(function (s) {
          body +=
            '<article class="prose-card" id="' + s.id + '"><h2>' + s.title + '</h2>' +
            '<div class="prose">' + esc(s.body).replace(/\n/g, "<br>") + "</div></article>";
        });
      } else {
        body += emptyState("📋", "توضیحاتی برای این مسابقه ثبت نشده است.");
      }

      if (c.status === "active") {
        body +=
          '<article class="prose-card" id="join"><h2>شرکت در مسابقه</h2>' +
          '<div id="joinBox" data-slug="' + esc(c.slug) + '">' +
          '<p class="muted">برای شرکت در این مسابقه ابتدا باید در انجمن ثبت‌نام کرده باشید. اطلاعات ثبت‌نام شما خودکار برای مدیر ارسال می‌شود.</p>' +
          '<div class="register-actions" style="justify-content:flex-start">' +
          '<button class="btn btn-primary" type="button" id="joinBtn">شرکت در مسابقه</button></div>' +
          '<div id="joinMessage" hidden></div></div></article>';
      }

      if (d.resultsPublished) {
        body += '<article class="prose-card" id="results"><h2>نتایج و رتبه‌ها</h2>';
        if (d.participants && d.participants.length) {
          body +=
            '<div class="table-wrap"><table class="data-table"><thead><tr>' +
            "<th>رتبه</th><th>شرکت‌کننده</th><th>مدرسه</th><th>پایه</th><th>امتیاز</th><th>وضعیت حضور</th>" +
            "</tr></thead><tbody>";
          d.participants.forEach(function (p) {
            var rankCell = p.rank === 1 ? '<span class="rank-badge rank-1">🥇</span>'
              : p.rank === 2 ? '<span class="rank-badge rank-2">🥈</span>'
              : p.rank === 3 ? '<span class="rank-badge rank-3">🥉</span>'
              : p.rank ? '<span class="rank-badge">' + faDigits(p.rank) + "</span>" : "—";
            body +=
              "<tr><td>" + rankCell + "</td>" +
              "<td><strong>" + esc(p.name) + '</strong><small class="mono">' + esc(p.code) + "</small></td>" +
              "<td>" + esc(p.school || "—") + "</td><td>" + esc(p.grade || "—") + "</td>" +
              "<td>" + (p.score !== null && p.score !== undefined ? faDigits(p.score) : "—") + "</td>" +
              '<td><span class="status-pill ' + esc(p.status) + '">' + esc(p.status) + "</span></td></tr>";
          });
          body += "</tbody></table></div>";
        } else {
          body += '<p class="muted">هنوز نتیجه‌ای برای این مسابقه ثبت نشده است.</p>';
        }
        body += "</article>";
      } else {
        body +=
          '<div class="notice notice-info"><span>ℹ️</span><p>نتایج و رتبه‌های این مسابقه پس از پایان داوری و اعلام رسمی انجمن، ' +
          'در همین صفحه و در <a href="honors.html">تالار افتخارات</a> منتشر خواهد شد.</p></div>';
      }

      body +=
        '<div class="contest-footer-actions">' +
        '<a class="btn btn-ghost" href="contests.html">بازگشت به فهرست مسابقات</a>' +
        '<a class="btn btn-ghost" href="students.html">مشاهده سوابق شرکت‌کنندگان</a></div>';
      body += "</div></section>";

      return hero + body;
    }).catch(function (err) {
      if (err.status === 404) return notFoundPage("مسابقه یافت نشد");
      throw err;
    });
  }

  /* ───────────────── تالار افتخارات ───────────────── */
  function renderHonors() {
    return api("/honors").then(function (d) {
      var items = d.items || [];
      var top = d.topStudents || [];
      var html = pageHero([["index.html", "خانه"], ["honors.html", "تالار افتخارات"]],
        "🏆 تالار افتخارات",
        "اسامی برگزیدگان و نفرات برتر هر مسابقه پس از پایان داوری در این بخش منتشر می‌شود");

      html += '<section class="section"><div class="container">';
      if (items.length) {
        html += '<div class="sub-head">نفرات برتر و افتخارات (' + faDigits(items.length) + ")</div>";
        html += '<div class="honor-grid">' + items.map(function (h) {
          var stu = h.student || {};
          return (
            '<div class="honor-card medal-' + esc(h.medal || "") + '">' +
            '<div class="honor-card-head"><span class="medal-emoji">' + medalEmoji(h.medal) + "</span>" +
            '<span class="badge">' + (MEDAL_NAMES[h.medal] || "تقدیر") + "</span></div>" +
            "<h3>" + esc(h.title || "") + "</h3>" +
            '<div class="honor-student"><div class="avatar">' + esc((stu.name || "؟").charAt(0)) + "</div><div>" +
            (stu.code
              ? '<a class="student-link" href="student.html?code=' + encodeURIComponent(stu.code) + '"><strong>' + esc(stu.name) + "</strong></a>"
              : "<strong>" + esc(stu.name || "") + "</strong>") +
            "<small>" + esc(stu.school || "—") + (stu.grade ? " • " + esc(stu.grade) : "") + "</small></div></div>" +
            (h.contest
              ? '<p class="honor-contest">' + (h.contest.slug
                ? '<a href="contest.html?slug=' + encodeURIComponent(h.contest.slug) + '">🎯 ' + esc(h.contest.title) + "</a>"
                : "🎯 " + esc(h.contest.title)) + "</p>"
              : "") +
            (h.note ? '<p class="honor-note">' + esc(h.note) + "</p>" : "") +
            (h.achievedAtLabel && h.achievedAtLabel !== "—" ? '<time class="honor-date">' + esc(h.achievedAtLabel) + "</time>" : "") +
            "</div>"
          );
        }).join("") + "</div>";
      } else {
        html +=
          '<div class="empty-state"><div class="empty-icon">🏅</div><h3>هنوز افتخاری ثبت نشده است</h3>' +
          "<p>پس از پایان مسابقات و اعلام نتایج، نفرات برتر اینجا معرفی می‌شوند.</p>" +
          '<a class="btn btn-ghost btn-sm" href="contests.html">مشاهده مسابقات</a></div>';
      }

      if (top.length) {
        html += '<div class="sub-head" style="margin-top:3rem">دانش‌آموزان برتر انجمن</div>';
        html += '<div class="table-wrap"><table class="data-table"><thead><tr>' +
          "<th>#</th><th>نام دانش‌آموز</th><th>شناسه</th><th>مدرسه</th><th>پایه</th><th>تعداد مسابقات</th><th>تعداد افتخارات</th>" +
          "</tr></thead><tbody>";
        top.forEach(function (s, i) {
          html +=
            "<tr><td><span class=\"rank-badge " + (i < 3 ? "rank-" + (i + 1) : "") + "\">" + faDigits(i + 1) + "</span></td>" +
            "<td>" + (s.code
              ? '<a class="student-link" href="student.html?code=' + encodeURIComponent(s.code) + '"><strong>' + esc(s.name) + "</strong></a>"
              : "<strong>" + esc(s.name) + "</strong>") + "</td>" +
            '<td class="mono">' + esc(s.code || "") + "</td>" +
            "<td>" + esc(s.school || "—") + "</td><td>" + esc(s.grade || "—") + "</td>" +
            "<td><b>" + faDigits(s.total) + "</b></td><td><b>" + faDigits(s.honors) + "</b></td></tr>";
        });
        html += "</tbody></table></div>";
      }
      html += "</div></section>";
      return html;
    });
  }

  /* ───────────────── اطلاعیه‌ها ───────────────── */
  function renderNews() {
    return api("/announcements").then(function (d) {
      var items = d.items || [];
      var html = pageHero([["index.html", "خانه"], ["news.html", "اطلاعیه‌ها"]],
        "📢 اطلاعیه‌ها و اخبار انجمن",
        "اعلامیه‌های رسمی، زمان‌بندی‌ها و خبرهای انجمن رباتیک انرژی اتمی بندرعباس");
      html += '<section class="section"><div class="container content-narrow">';
      if (items.length) {
        html += '<div class="news-list news-list-full">' + items.map(function (a) {
          var body = String(a.body || "");
          return (
            '<a class="news-item" href="news-item.html?slug=' + encodeURIComponent(a.slug) + '">' +
            '<div class="news-item-head"><span class="news-badges">' +
            (a.pinned ? '<span class="pin">📌 سنجاق‌شده</span>' : "") + "</span>" +
            "<time datetime=\"" + esc(a.publishedAt || "") + "\">" +
            esc(a.publishedAtLabel || fmtDate(a.publishedAt)) + " • " + esc(relative(a.publishedAt)) + "</time></div>" +
            "<h2>" + esc(a.title) + "</h2>" +
            "<p>" + esc(body.length > 220 ? body.slice(0, 220).trim() + "…" : body) + "</p>" +
            '<span class="read-more">ادامه مطلب →</span></a>'
          );
        }).join("") + "</div>";
      } else {
        html +=
          '<div class="empty-state"><div class="empty-icon">📢</div><h3>اطلاعیه‌ای منتشر نشده است</h3>' +
          "<p>به‌زودی خبرها و اعلامیه‌های انجمن در همین بخش قرار می‌گیرد.</p></div>";
      }
      html += "</div></section>";
      return html;
    });
  }

  function renderNewsItem() {
    var slug = new URLSearchParams(location.search).get("slug") || "";
    if (!slug) return Promise.resolve(notFoundPage("اطلاعیه یافت نشد"));
    return api("/announcements/" + encodeURIComponent(slug)).then(function (d) {
      var a = d.announcement;
      document.title = a.title + " | انجمن رباتیک انرژی اتمی بندرعباس";
      var html =
        '<section class="page-hero"><div class="container content-narrow">' +
        '<nav class="breadcrumbs" aria-label="مسیر"><a href="index.html">خانه</a> <span>/</span> ' +
        '<a href="news.html">اطلاعیه‌ها</a> <span>/</span> <span>' + esc(a.title) + "</span></nav>" +
        '<div class="badge-row">' + (a.pinned ? '<span class="pin">📌 سنجاق‌شده</span>' : "") +
        '<time datetime="' + esc(a.publishedAt || "") + '">' +
        esc(a.publishedAtLabel || fmtDate(a.publishedAt)) + " • " + esc(relative(a.publishedAt)) + "</time></div>" +
        "<h1>" + esc(a.title) + "</h1></div></section>" +
        '<section class="section"><div class="container content-narrow">' +
        '<article class="prose-card"><div class="prose">' + esc(a.body || "").replace(/\n/g, "<br>") + "</div></article>" +
        '<div class="contest-footer-actions">' +
        '<a class="btn btn-ghost" href="news.html">بازگشت به اطلاعیه‌ها</a>' +
        '<a class="btn btn-ghost" href="contests.html">مشاهده مسابقات</a></div>' +
        "</div></section>";
      return html;
    }).catch(function (err) {
      if (err.status === 404) return notFoundPage("اطلاعیه یافت نشد");
      throw err;
    });
  }

  /* ───────────────── دانش‌آموزان ───────────────── */
  function fetchAllStudents() {
    var out = [], page = 1;
    function step() {
      return api("/students?page=" + page + "&limit=48").then(function (d) {
        out = out.concat(d.items || []);
        if (d.pagination && page < d.pagination.pages && page < 25) {
          page += 1;
          return step();
        }
        return out;
      });
    }
    return step();
  }

  function renderStudents() {
    return fetchAllStudents().then(function (items) {
      var html = pageHero([["index.html", "خانه"], ["students.html", "دانش‌آموزان"]],
        "🎓 دانش‌آموزان و شرکت‌کنندگان",
        "فهرست دانش‌آموزانی که مدیر انجمن نمایش عمومی پروفایل آن‌ها را فعال کرده است",
        '<div class="hero-cta-row"><a class="btn btn-primary" href="register.html">ثبت‌نام در انجمن</a></div>');
      html += '<section class="section"><div class="container">';
      if (items.length) {
        html += '<div class="sub-head">نتایج (' + faDigits(items.length) + " نفر)</div>";
        html += '<div class="student-grid">' + items.map(function (s) {
          return (
            '<a class="student-card" href="student.html?code=' + encodeURIComponent(s.code) + '">' +
            '<div class="student-card-head"><div class="avatar avatar-lg">' + esc((s.name || "؟").charAt(0)) + "</div>" +
            "<div><h3>" + esc(s.name) + '</h3><span class="mono muted">' + esc(s.code) + "</span></div></div>" +
            '<div class="student-card-meta"><span>🏫 ' + esc(s.school || "—") + "</span><span>📚 " + esc(s.grade || "—") + "</span></div>" +
            '<div class="student-card-stats"><span><b>' + faDigits(s.total) + "</b> مسابقه</span>" +
            "<span><b>" + faDigits(s.honorCount) + "</b> افتخار</span></div></a>"
          );
        }).join("") + "</div>";
      } else {
        html += emptyState("🔍", "هنوز پروفایل عمومی برای دانش‌آموزان منتشر نشده است.",
          '<a class="btn btn-ghost btn-sm" href="register.html">ثبت‌نام در انجمن</a>');
      }
      html += "</div></section>";
      return html;
    });
  }

  function renderStudent() {
    var code = new URLSearchParams(location.search).get("code") || "";
    if (!code) return Promise.resolve(notFoundPage("پروفایل عمومی یافت نشد"));
    var statusLabels = { registered: "ثبت‌نام‌شده", present: "حاضر", absent: "غایب", disqualified: "رد صلاحیت" };

    return api("/students/" + encodeURIComponent(code)).then(function (d) {
      var s = d.student;
      document.title = s.name + " — پروفایل دانش‌آموز | انجمن رباتیک انرژی اتمی بندرعباس";

      var html =
        '<section class="page-hero student-hero"><div class="container">' +
        '<nav class="breadcrumbs" aria-label="مسیر"><a href="index.html">خانه</a> <span>/</span> ' +
        '<a href="students.html">دانش‌آموزان</a> <span>/</span> <span>' + esc(s.name) + "</span></nav>" +
        '<div class="profile-head"><div class="avatar avatar-xl">' + esc((s.name || "؟").charAt(0)) + "</div>" +
        '<div class="profile-info"><div class="badge-row">' +
        '<span class="chip mono">' + esc(s.code) + "</span>" +
        '<span class="chip">🏫 ' + esc(s.school || "مدرسه‌ای ثبت نشده") + "</span>" +
        '<span class="chip">📚 ' + esc(s.grade || "—") + "</span></div>" +
        "<h1>" + esc(s.name) + "</h1>" +
        (s.bio ? '<p class="hero-lead">' + esc(s.bio) + "</p>" : "") +
        "</div>" +
        '<div class="profile-stats">' +
        '<div class="stat"><b>' + faDigits(s.total) + "</b><span>مسابقه</span></div>" +
        '<div class="stat"><b>' + faDigits(s.honorCount) + "</b><span>افتخار</span></div>" +
        '<div class="stat"><b>' + faDigits(s.realCount) + "</b><span>ثبت‌شده</span></div>" +
        (s.manualCount > 0 ? '<div class="stat"><b>' + faDigits(s.manualCount) + "</b><span>آمار دستی</span></div>" : "") +
        "</div></div></div></section>";

      html += '<section class="section"><div class="container two-col"><div>';
      html += '<div class="sub-head">سوابق حضور در مسابقات</div>';
      if (d.participations && d.participations.length) {
        html += '<div class="timeline">' + d.participations.map(function (p) {
          return (
            '<div class="timeline-item"><span class="timeline-dot ' + esc(p.contestStatus || "") + '"></span><div class="timeline-body">' +
            '<div class="timeline-head">' +
            (p.contestSlug
              ? '<a href="contest.html?slug=' + encodeURIComponent(p.contestSlug) + '"><strong>' + esc(p.contestTitle) + "</strong></a>"
              : "<strong>" + esc(p.contestTitle) + "</strong>") +
            '<span class="status-pill ' + esc(p.status) + '">' + (statusLabels[p.status] || esc(p.status)) + "</span></div>" +
            '<div class="timeline-meta"><time>' + esc(p.startsAtLabel || "—") + "</time>" +
            (p.rank ? " • رتبه " + faDigits(p.rank) : "") +
            (p.score !== null && p.score !== undefined ? " • امتیاز " + faDigits(p.score) : "") +
            "</div></div></div>"
          );
        }).join("") + "</div>";
      } else {
        html += emptyState("📝", "سوابق مسابقه‌ای ثبت نشده است.");
      }

      if (d.manualStats && d.manualStats.length) {
        html += '<div class="sub-head" style="margin-top:2rem">آمار ثبت‌شده توسط مدیر</div><div class="manual-stats">';
        d.manualStats.forEach(function (m) {
          html += '<div class="manual-stat"><b>' + faDigits(m.count) + "</b><div><strong>" + esc(m.label) + "</strong>" +
            (m.note ? "<small>" + esc(m.note) + "</small>" : "") + "</div></div>";
        });
        html += "</div>";
        html += '<p class="muted small-note">تعداد کل مسابقات = ' + faDigits(s.realCount) + " سوابق ثبت‌شده" +
          (s.manualCount > 0 ? " + " + faDigits(s.manualCount) + " آمار دستی" : "") +
          " = <b>" + faDigits(s.total) + "</b></p>";
      }
      html += "</div>";

      html += '<div><div class="sub-head">افتخارات و رتبه‌ها</div>';
      if (d.honors && d.honors.length) {
        html += '<div class="honor-list">' + d.honors.map(function (h) {
          return (
            '<div class="honor-row medal-' + esc(h.medal || "") + '">' +
            '<span class="medal-emoji">' + medalEmoji(h.medal) + "</span><div><strong>" + esc(h.title || "") + "</strong>" +
            "<small>" + (MEDAL_NAMES[h.medal] || "تقدیر") +
            (h.contest ? " • " + esc(h.contest.title) : "") +
            (h.achievedAtLabel && h.achievedAtLabel !== "—" ? " • " + esc(h.achievedAtLabel) : "") + "</small>" +
            (h.note ? '<p class="honor-note">' + esc(h.note) + "</p>" : "") +
            "</div></div>"
          );
        }).join("") + "</div>";
      } else {
        html += emptyState("🏅", "افتخاری ثبت نشده است.");
      }
      html +=
        '<div class="notice notice-info" style="margin-top:1.5rem"><span>🔒</span>' +
        "<p>این صفحه تنها شامل اطلاعاتی است که مدیر انجمن انتشار آن را مجاز کرده است.</p></div>";
      html += "</div></div></section>";
      return html;
    }).catch(function (err) {
      if (err.status === 404) return notFoundPage("پروفایل عمومی یافت نشد");
      throw err;
    });
  }

  /* ───────────────── ثبت‌نام ───────────────── */
  function renderRegister() {
    var html = pageHero([["index.html", "خانه"], ["register.html", "ثبت‌نام"]],
      "📝 ثبت‌نام دانش‌آموزان",
      "با ثبت‌نام، شناسه اختصاصی می‌گیرید و می‌توانید در مسابقات انجمن شرکت کنید. اطلاعات شما مستقیماً برای مدیر ارسال می‌شود.");
    html += '<section class="section"><div class="container content-narrow">';

    html +=
      '<div class="register-card" id="regDone" hidden><div class="register-done">' +
      '<div class="register-done-icon">✅</div><h2>ثبت‌نام شما انجام شد</h2>' +
      '<p class="muted">این شناسه را نگه دارید؛ با آن می‌توانید در مسابقات شرکت کنید.</p>' +
      '<div class="register-info">' +
      '<div class="reg-row"><span>نام و نام خانوادگی</span><b id="doneName">—</b></div>' +
      '<div class="reg-row"><span>مدرسه</span><b id="doneSchool">—</b></div>' +
      '<div class="reg-row"><span>پایه تحصیلی</span><b id="doneGrade">—</b></div>' +
      '<div class="reg-row"><span>شماره موبایل</span><b id="donePhone" dir="ltr">—</b></div>' +
      '<div class="reg-row reg-code"><span>شناسه اختصاصی</span><b id="doneCode" dir="ltr">—</b></div></div>' +
      '<div class="register-actions">' +
      '<a class="btn btn-primary" href="contests.html">مشاهده مسابقات و شرکت</a>' +
      '<button class="btn btn-ghost" type="button" id="regLogout">خروج از ثبت‌نام</button></div>' +
      '<p class="muted register-hint">«خروج» برای پاک شدن اطلاعات از این دستگاه است (مثلاً کامپیوتر مشترک).</p>' +
      "</div></div>";

    html +=
      '<div class="register-card" id="regFormCard"><form class="register-form" id="registerForm" novalidate>' +
      "<h2>فرم ثبت‌نام</h2><p class=\"muted\">همه فیلدها الزامی است.</p>" +
      '<div class="form-grid">' +
      field("نام", "firstName", "text", "مثال: محمد", "given-name", 60) +
      field("نام خانوادگی", "lastName", "text", "مثال: رضایی", "family-name", 60) +
      field("نام مدرسه", "school", "text", "مثال: دبیرستان شهید بهشتی", "", 120) +
      field("پایه تحصیلی", "grade", "text", "مثال: دهم", "", 40) +
      '<label class="field field-full"><span>شماره موبایل</span>' +
      '<input type="tel" name="phone" id="phone" required maxlength="11" inputmode="numeric" dir="ltr" placeholder="09123456789" autocomplete="tel"></label>' +
      "</div>" +
      '<div class="form-alert" id="regError" hidden></div>' +
      '<button class="btn btn-primary btn-block btn-lg" type="submit" id="regSubmit">ثبت‌نام و دریافت شناسه</button>' +
      "</form></div>";

    html +=
      '<div class="notice notice-info" style="margin-top:1.4rem"><span>ℹ️</span>' +
      "<p>پس از ثبت‌نام، برای شرکت در هر مسابقه کافی است وارد صفحه آن مسابقه شوید و دکمه «شرکت در مسابقه» را بزنید؛ " +
      "اطلاعات ثبت‌نام شما خودکار برای مدیر ارسال می‌شود.</p></div>";

    html += "</div></section>";
    return Promise.resolve(html);
  }

  function field(label, name, type, placeholder, autocomplete, max) {
    return (
      '<label class="field"><span>' + label + "</span>" +
      '<input type="' + type + '" name="' + name + '" id="' + name + '" required maxlength="' + max + '" ' +
      'placeholder="' + placeholder + '"' + (autocomplete ? ' autocomplete="' + autocomplete + '"' : "") + "></label>"
    );
  }

  /* ───────────────── درباره ───────────────── */
  function renderAbout() {
    return shellP.then(function () {
      var text = (SITE && SITE.settings && SITE.settings.about_text) || "";
      var html = pageHero([["index.html", "خانه"], ["about.html", "درباره انجمن"]],
        "درباره انجمن رباتیک انرژی اتمی بندرعباس",
        "معرفی اهداف، حوزه‌های فعالیت و روش کار انجمن");
      html += '<section class="section"><div class="container content-narrow">';
      html += '<article class="prose-card"><div class="prose">' +
        (text ? esc(text).replace(/\n/g, "<br>") : "<p class=\"muted\">متنی ثبت نشده است.</p>") + "</div></article>";
      html += '<div class="feature-grid" style="margin-top:2rem">' +
        feature("🎯", "i-cyan", "هدف انجمن", "پرورش مهارت‌های مهندسی، کار تیمی و حل مسئله در دانش‌آموزان از طریق رقابت‌های سالم علمی") +
        feature("🧩", "i-violet", "حوزه فعالیت", "رباتیک، اتوماسیون، هوش مصنوعی، برنامه‌نویسی و پروژه‌های کاربردی دانش‌آموزی") +
        feature("📋", "i-amber", "شیوه برگزاری", "برگزاری لیگ‌ها و چالش‌های فصلی با قوانین شفاف، داوری عادلانه و ثبت رسمی نتایج") +
        feature("🤝", "i-green", "همکاری", "تعامل با مدارس، معلمان و خانواده‌ها برای معرفی استعدادهای برتر بندرعباس") +
        "</div></div></section>";
      return html;
    });
  }

  function notFoundPage(title) {
    return (
      '<section class="page-hero"><div class="container"><h1>' + esc(title) + "</h1></div></section>" +
      '<section class="section"><div class="container content-narrow">' +
      emptyState("🔍", "محتوای مورد نظر پیدا نشد.",
        '<a class="btn btn-ghost btn-sm" href="index.html">بازگشت به صفحه اصلی</a>') +
      "</div></section>"
    );
  }

  /* ───────────────── ثبت‌نام / شرکت در مسابقه ───────────────── */
  var StudentSession = (function () {
    var KEY = "rb_student";
    return {
      get: function () { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } },
      set: function (v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} },
      clear: function () { try { localStorage.removeItem(KEY); } catch (e) {} },
    };
  })();

  function initRegister() {
    var form = document.getElementById("registerForm");
    if (!form) return;
    var card = document.getElementById("regFormCard");
    var done = document.getElementById("regDone");
    var errBox = document.getElementById("regError");
    var submit = document.getElementById("regSubmit");
    var logout = document.getElementById("regLogout");

    function showDone(s) {
      document.getElementById("doneName").textContent = s.name;
      document.getElementById("doneSchool").textContent = s.school;
      document.getElementById("doneGrade").textContent = s.grade;
      document.getElementById("donePhone").textContent = faDigits(s.phone || "");
      document.getElementById("doneCode").textContent = s.code;
      if (card) card.hidden = true;
      if (done) done.hidden = false;
    }

    var saved = StudentSession.get();
    if (saved && saved.code) showDone(saved);

    if (logout) {
      logout.addEventListener("click", function () {
        StudentSession.clear();
        if (done) done.hidden = true;
        if (card) card.hidden = false;
        form.reset();
        if (errBox) {
          errBox.hidden = false;
          errBox.classList.add("is-ok");
          errBox.textContent = "خروج انجام شد؛ اطلاعات این دستگاه پاک شد.";
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (errBox) { errBox.hidden = true; errBox.classList.remove("is-ok"); }
      var payload = {
        firstName: (form.firstName.value || "").trim(),
        lastName: (form.lastName.value || "").trim(),
        school: (form.school.value || "").trim(),
        grade: (form.grade.value || "").trim(),
        phone: (form.phone.value || "").trim(),
      };
      if (!payload.firstName || !payload.lastName || !payload.school || !payload.grade || !payload.phone) {
        errBox.hidden = false;
        errBox.textContent = "لطفاً همه فیلدها را کامل پر کنید.";
        return;
      }
      submit.disabled = true;
      submit.textContent = "در حال ثبت…";
      post("/register", payload).then(function (data) {
        StudentSession.set(data.student);
        showDone(data.student);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }).catch(function (err) {
        errBox.hidden = false;
        errBox.textContent = (err && err.message) || "ثبت‌نام ناموفق بود؛ دوباره تلاش کنید.";
      }).then(function () {
        submit.disabled = false;
        submit.textContent = "ثبت‌نام و دریافت شناسه";
      });
    });
  }

  function initJoinContest() {
    var box = document.getElementById("joinBox");
    if (!box) return;
    var btn = document.getElementById("joinBtn");
    var msg = document.getElementById("joinMessage");
    var slug = box.getAttribute("data-slug");

    function showMsg(text, kind) {
      if (!msg) return;
      msg.hidden = false;
      msg.className = "form-alert" + (kind === "ok" ? " is-ok" : "");
      msg.textContent = text;
    }

    if (!btn) return;
    btn.addEventListener("click", function () {
      var s = StudentSession.get();
      if (!s || !s.code) {
        showMsg("برای شرکت در مسابقه ابتدا باید ثبت‌نام کنید. از منوی بالا «ثبت‌نام» را بزنید.", "err");
        if (!document.getElementById("joinRegLink")) {
          var a = document.createElement("a");
          a.id = "joinRegLink";
          a.className = "btn btn-primary btn-sm";
          a.href = "register.html";
          a.textContent = "رفتن به صفحه ثبت‌نام";
          a.style.marginTop = ".7rem";
          msg.insertAdjacentElement("afterend", a);
        }
        return;
      }
      btn.disabled = true;
      btn.textContent = "در حال ارسال…";
      post("/contests/" + encodeURIComponent(slug) + "/participate", { code: s.code }).then(function (data) {
        showMsg((data.already ? "" : "✅ ") + data.message, "ok");
        btn.textContent = "ثبت شد ✓";
      }).catch(function (err) {
        if (err && err.data && err.data.needRegister) {
          StudentSession.clear();
          showMsg(err.data.error || "ثبت‌نام شما پیدا نشد؛ لطفاً دوباره ثبت‌نام کنید.", "err");
        } else {
          showMsg((err && err.message) || "ثبت‌نام در مسابقه انجام نشد.", "err");
        }
        btn.disabled = false;
        btn.textContent = "شرکت در مسابقه";
      });
    });
  }

  /* ───────────────── رفتارهای عمومی UI ───────────────── */
  function initNav() {
    var toggle = document.getElementById("navToggle");
    var nav = document.getElementById("mainNav");
    if (!toggle || !nav) return;
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  function initHeader() {
    var header = document.getElementById("siteHeader");
    if (!header) return;
    var onScroll = function () { header.classList.toggle("is-scrolled", window.scrollY > 8); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  function animateCount(el) {
    var target = Number(el.getAttribute("data-countup")) || 0;
    if (target <= 0) { el.textContent = faDigits(0); return; }
    var duration = 1200;
    var start = performance.now();
    function frame(now) {
      var p = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = faDigits(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function initCounters() {
    var nodes = document.querySelectorAll("[data-countup]");
    if (!nodes.length) return;
    if (!("IntersectionObserver" in window)) { nodes.forEach(animateCount); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { animateCount(entry.target); io.unobserve(entry.target); }
      });
    }, { threshold: 0.4 });
    nodes.forEach(function (n) { io.observe(n); });
  }

  function initReveal() {
    var targets = document.querySelectorAll(
      ".feature-card, .contest-card, .honor-card, .student-card, .news-item, .podium, .engineer-card"
    );
    if (!targets.length || !("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add("is-visible"); io.unobserve(entry.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    targets.forEach(function (t) { t.classList.add("reveal"); io.observe(t); });
  }

  /* ───────────────── راه‌اندازی ───────────────── */
  var RENDERERS = {
    home: renderHome,
    contests: renderContests,
    contest: renderContest,
    honors: renderHonors,
    news: renderNews,
    newsItem: renderNewsItem,
    students: renderStudents,
    student: renderStudent,
    register: renderRegister,
    about: renderAbout,
  };

  var shellP = Promise.all([api("/site"), api("/stats")]).then(function (r) {
    SITE = r[0];
    STATS = (r[1] && r[1].stats) || {};
    return r;
  });

  function start() {
    var main = document.getElementById("main");
    if (!main) return;

    // تزریق شل سایت
    main.insertAdjacentHTML("beforebegin", headerHTML() + splashHTML());
    main.insertAdjacentHTML("afterend", footerHTML());

    Boot.init();
    initNav();
    initHeader();

    var renderer = RENDERERS[PAGE];
    var pageP = renderer ? renderer() : Promise.resolve(notFoundPage("صفحه یافت نشد"));

    Promise.all([shellP, pageP])
      .then(function (r) {
        main.innerHTML = r[1];
        fillShell();
        initCounters();
        initReveal();
        initRegister();
        initJoinContest();
        finishBoot();
      })
      .catch(function (err) {
        console.error(err);
        Boot.fail((err && err.message) || "");
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
