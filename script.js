(function generateLiquidAppIcons() {
  var c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  var ctx = c.getContext("2d");

  var grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, "#38bdf8");
  grad.addColorStop(0.55, "#0071e3");
  grad.addColorStop(1, "#1d4ed8");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(0, 0, 512, 512, 120);
  ctx.fill();

  var shine = ctx.createLinearGradient(0, 0, 0, 260);
  shine.addColorStop(0, "rgba(255,255,255,0.45)");
  shine.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.roundRect(14, 14, 484, 246, 108);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(256, 94);
  ctx.bezierCurveTo(256, 94, 142, 234, 142, 316);
  ctx.arc(256, 316, 114, Math.PI, 0, true);
  ctx.bezierCurveTo(370, 234, 256, 94, 256, 94);
  ctx.closePath();
  ctx.fill();

  var pngUrl = c.toDataURL("image/png");
  var oldIcons = document.querySelectorAll("link[rel*='icon']");
  for (var i = 0; i < oldIcons.length; i++) oldIcons[i].remove();

  var link = document.createElement("link");
  link.rel = "icon";
  link.type = "image/png";
  link.href = pngUrl;
  document.head.appendChild(link);

  var appleLink = document.createElement("link");
  appleLink.rel = "apple-touch-icon";
  appleLink.href = pngUrl;
  document.head.appendChild(appleLink);
})();
var chatStream = document.getElementById("chatStream");
var chatForm = document.getElementById("chatForm");
var userInput = document.getElementById("userInput");
var voiceEnabled = false;
var lastSubjectTitle = null;
var lastDeepExtract = null;
var uploadedDoc = null;
var neuralActive = false;
var gpuQuality = "Ultra";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(function() {});
}

var state = {
  currentUser: null,
  users: {},
  pins: new Array(),
  notes: "Quick Workspace Notes:\n- Push Liquid AI v8.50 to GitHub Pages",
  personaIdx: 0,
  tintIdx: 0,
  darkMode: false,
  gpuQuality: "Ultra",
  neuralActive: false,
  voiceEnabled: false,
  xmas: false,
  activeId: "t1",
  threads: new Array({ id: "t1", title: "Untitled Session", msgs: new Array() })
};

try {
  var saved = localStorage.getItem("liquid_ai_v850_master");
  if (saved) state = Object.assign(state, JSON.parse(saved));
} catch (e) {}

function getUserPrefsSnapshot() {
  return {
    personaIdx: state.personaIdx || 0,
    tintIdx: state.tintIdx || 0,
    darkMode: Boolean(state.darkMode),
    gpuQuality: state.gpuQuality || "Ultra",
    neuralActive: Boolean(state.neuralActive),
    voiceEnabled: Boolean(state.voiceEnabled),
    xmas: Boolean(state.xmas)
  };
}

function saveState() {
  if (state.currentUser && state.users[state.currentUser]) {
    state.users[state.currentUser].threads = state.threads;
    state.users[state.currentUser].pins = state.pins;
    state.users[state.currentUser].notes = state.notes;
    state.users[state.currentUser].activeId = state.activeId;
    state.users[state.currentUser].prefs = getUserPrefsSnapshot();
  }
  try { localStorage.setItem("liquid_ai_v850_master", JSON.stringify(state)); } catch (e) {}
}

function getActiveThread() {
  for (var i = 0; i < state.threads.length; i++) {
    if (state.threads.at(i).id === state.activeId) return state.threads.at(i);
  }
  return state.threads.at(0);
}

function u(host, path) {
  return "https://" + host.join(".") + "/" + path.join("/");
}

async function getJsonFast(url, timeoutMs) {
  var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function() { ctrl.abort(); }, timeoutMs || 3500) : null;
  try {
    var r = await fetch(url, ctrl ? { signal: ctrl.signal } : {});
    if (timer) clearTimeout(timer);
    return r.ok ? await r.json() : null;
  } catch (e) {
    if (timer) clearTimeout(timer);
    return null;
  }
}

var personas = new Array(
  { label: "Standard", prefix: "" },
  { label: "Direct", prefix: "" },
  { label: "Step-by-Step", prefix: "Step-by-Step Reasoning:\n\n" }
);
var accents = new Array(
  { label: "Ocean Blue", hex: "#0071e3", soft: "rgba(0, 113, 227, 0.14)" },
  { label: "Emerald Mint", hex: "#059669", soft: "rgba(5, 150, 105, 0.14)" },
  { label: "Sunset Coral", hex: "#e11d48", soft: "rgba(225, 29, 72, 0.14)" },
  { label: "Royal Violet", hex: "#7c3aed", soft: "rgba(124, 58, 237, 0.14)" },
  { label: "Graphite", hex: "#334155", soft: "rgba(51, 65, 85, 0.14)" }
);
var promptHistory = new Array();
var historyCursor = -1;

function applyUserPrefs(prefs) {
  prefs = prefs || {};
  state.personaIdx = prefs.personaIdx || 0;
  state.tintIdx = prefs.tintIdx || 0;
  state.darkMode = Boolean(prefs.darkMode);
  state.gpuQuality = prefs.gpuQuality || "Ultra";
  state.neuralActive = Boolean(prefs.neuralActive);
  state.voiceEnabled = Boolean(prefs.voiceEnabled);
  state.xmas = Boolean(prefs.xmas);
  state.accentIdx = prefs.accentIdx || 0;
  var curAcc = accents.at(state.accentIdx) || accents.at(0);
  document.documentElement.style.setProperty("--accent", curAcc.hex);
  document.documentElement.style.setProperty("--accent-soft", curAcc.soft);
  var accentBtn = document.getElementById("accentBtn");
  if (accentBtn) accentBtn.textContent = curAcc.label;

  gpuQuality = state.gpuQuality;
  neuralActive = state.neuralActive;
  voiceEnabled = state.voiceEnabled;

  document.body.classList.toggle("dark-mode", state.darkMode);
  document.documentElement.classList.toggle("dark-mode", state.darkMode);
  var themeBtn = document.getElementById("themeBtn");
  if (themeBtn) themeBtn.textContent = state.darkMode ? "Dark" : "Light";

  document.body.classList.remove("tint-glacier", "tint-sand");
  var tintsList = new Array({ cls: "", label: "Studio Neutral" }, { cls: "tint-glacier", label: "Glacier Mist" }, { cls: "tint-sand", label: "Warm Sand" });
  var curTint = tintsList.at(state.tintIdx) || tintsList.at(0);
  if (curTint.cls) document.body.classList.add(curTint.cls);
  var gtBtn = document.getElementById("glassThemeBtn");
  if (gtBtn) gtBtn.textContent = curTint.label;

  var pBtn = document.getElementById("personaBtn");
  if (pBtn) pBtn.textContent = personas.at(state.personaIdx).label;

  var gpuBtn = document.getElementById("gpuBtn");
  if (gpuBtn) { gpuBtn.textContent = gpuQuality; gpuBtn.classList.toggle("active", gpuQuality !== "Eco"); }

  var neuralBtn = document.getElementById("neuralBtn");
  if (neuralBtn) { neuralBtn.textContent = neuralActive ? "On (Hybrid)" : "Off"; neuralBtn.classList.toggle("active", neuralActive); }

  var voBtn = document.getElementById("voiceOutBtn");
  if (voBtn) { voBtn.textContent = voiceEnabled ? "On" : "Off"; voBtn.classList.toggle("active", voiceEnabled); }

  if (typeof applyXmas === "function") applyXmas(state.xmas);
}

/* =========================================================
   1. PER-USER ACCOUNTS PROFILE + $0.00 FOUNDER MEMBERSHIP
   ========================================================= */
var authMode = "signin";

function initAuthAndPlans() {
  var planBtn = document.getElementById("planBtn");
  var accountBtn = document.getElementById("accountBtn");
  if (!planBtn || !accountBtn) return;

  function refreshAuthLabel() {
    if (state.currentUser && state.users[state.currentUser]) {
      accountBtn.textContent = state.users[state.currentUser].name;
      accountBtn.classList.add("active");
    } else {
      accountBtn.textContent = "Sign In";
      accountBtn.classList.remove("active");
    }
  }

  var planModal = document.createElement("div");
  planModal.className = "sheet-backdrop";
  planModal.innerHTML =
    '<div class="sheet-panel" style="max-width:410px;">' +
      '<div class="sheet-header"><h2>Membership Plans</h2><button type="button" id="closePlanBtn" class="sheet-close">&times;</button></div>' +
      '<div class="sheet-content">' +
        '<div class="rel-card" style="border:1.5px solid var(--accent);">' +
          '<div class="rel-badge">ACTIVE TIER • FREE FOREVER</div>' +
          '<h3 style="font-size:1.15rem;margin:6px 0;">Liquid Founder Unlimited — $0.00 / mo</h3>' +
          '<p style="margin:6px 0 12px;">Includes Comparison Tables, Data Charts, Offline PWA App Mode, Share Links, Mini-Apps, TF-IDF Document Q&A, GPU Ray-Tracing, and Per-User Sync at $0.00.</p>' +
          '<button type="button" id="claimPlanBtn" class="tb-pill active" style="width:100%;padding:9px;">Active ($0.00 / mo)</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  document.body.appendChild(planModal);

  var authModal = document.createElement("div");
  authModal.className = "sheet-backdrop";
  authModal.innerHTML =
    '<div class="sheet-panel" style="max-width:410px;">' +
      '<div class="sheet-header"><h2 id="authTitle">Account Profile</h2><button type="button" id="closeAuthBtn" class="sheet-close">&times;</button></div>' +
      '<div class="sheet-content">' +
        '<div id="authLoggedBox" style="display:none;">' +
          '<div class="profile-hero">' +
            '<div class="profile-avatar" id="profAvatar">L</div>' +
            '<div><strong id="profNameDisplay" style="font-size:1rem;display:block;">User</strong><span id="profEmailDisplay" style="font-size:0.78rem;color:var(--ink-2);">user@liquid.ai</span></div>' +
          '</div>' +
          '<div class="profile-stats">' +
            '<div class="stat-box"><strong id="statSessions">1</strong><span>Sessions</span></div>' +
            '<div class="stat-box"><strong id="statMsgs">0</strong><span>Messages</span></div>' +
            '<div class="stat-box"><strong id="statPins">0</strong><span>Pinned</span></div>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">' +
            '<input type="text" id="profEditName" placeholder="Display Name" style="padding:8px 11px;border-radius:10px;border:1px solid var(--subtle-line);background:var(--glass-card);color:var(--ink-1);" />' +
            '<input type="text" id="profEditBio" placeholder="Workspace Bio / Role" style="padding:8px 11px;border-radius:10px;border:1px solid var(--subtle-line);background:var(--glass-card);color:var(--ink-1);" />' +
            '<button type="button" id="saveProfileBtn" class="tb-pill active" style="padding:8px;">Save Profile</button>' +
          '</div>' +
          '<button type="button" id="signOutBtn" class="tb-pill" style="width:100%;">Sign Out</button>' +
        '</div>' +
        '<form id="authForm" style="display:flex;flex-direction:column;gap:10px;">' +
          '<input type="text" id="authNameInput" placeholder="Display Name" style="display:none;padding:9px 12px;border-radius:10px;border:1px solid var(--subtle-line);background:var(--glass-card);color:var(--ink-1);" />' +
          '<input type="email" id="authEmailInput" placeholder="Email address" required style="padding:9px 12px;border-radius:10px;border:1px solid var(--subtle-line);background:var(--glass-card);color:var(--ink-1);" />' +
          '<input type="password" id="authPassInput" placeholder="Password" required style="padding:9px 12px;border-radius:10px;border:1px solid var(--subtle-line);background:var(--glass-card);color:var(--ink-1);" />' +
          '<div id="authError" style="color:#ef4444;font-size:0.78rem;"></div>' +
          '<button type="submit" class="tb-pill active" style="padding:9px;">Continue</button>' +
          '<button type="button" id="toggleAuthModeBtn" class="pop-action" style="text-align:center;">Need an account? Sign Up</button>' +
        '</form>' +
      '</div>' +
    '</div>';
  document.body.appendChild(authModal);

  planBtn.onclick = function() { planModal.classList.add("open"); };
  document.getElementById("closePlanBtn").onclick = function() { planModal.classList.remove("open"); };
  planModal.onclick = function(e) { if (e.target === planModal) planModal.classList.remove("open"); };
  document.getElementById("claimPlanBtn").onclick = function() { this.textContent = "Verified Active ($0.00)"; };

  var authForm = document.getElementById("authForm");
  accountBtn.onclick = function() {
    var acct = state.currentUser ? state.users[state.currentUser] : null;
    document.getElementById("authLoggedBox").style.display = acct ? "block" : "none";
    authForm.style.display = acct ? "none" : "flex";
    if (acct) {
      document.getElementById("authTitle").textContent = "Your Liquid Profile";
      document.getElementById("profAvatar").textContent = (acct.name || "L").charAt(0).toUpperCase();
      document.getElementById("profNameDisplay").textContent = acct.name + (acct.bio ? " • " + acct.bio : "");
      document.getElementById("profEmailDisplay").textContent = state.currentUser + " • Founder ($0.00)";
      document.getElementById("profEditName").value = acct.name || "";
      document.getElementById("profEditBio").value = acct.bio || "";
      var totalMsgs = state.threads.reduce(function(sum, t) { return sum + t.msgs.length; }, 0);
      document.getElementById("statSessions").textContent = String(state.threads.length);
      document.getElementById("statMsgs").textContent = String(totalMsgs);
      document.getElementById("statPins").textContent = String(state.pins.length);
    } else {
      document.getElementById("authTitle").textContent = authMode === "signup" ? "Create Account" : "Sign In to Liquid AI";
    }
    authModal.classList.add("open");
  };

  document.getElementById("saveProfileBtn").onclick = function() {
    if (!state.currentUser || !state.users[state.currentUser]) return;
    var newName = document.getElementById("profEditName").value.trim();
    var newBio = document.getElementById("profEditBio").value.trim();
    if (newName) state.users[state.currentUser].name = newName;
    state.users[state.currentUser].bio = newBio;
    saveState(); refreshAuthLabel();
    this.textContent = "Saved!";
    var self = this;
    setTimeout(function() { self.textContent = "Save Profile"; }, 1200);
  };

  document.getElementById("closeAuthBtn").onclick = function() { authModal.classList.remove("open"); };
  authModal.onclick = function(e) { if (e.target === authModal) authModal.classList.remove("open"); };

  document.getElementById("toggleAuthModeBtn").onclick = function() {
    authMode = authMode === "signin" ? "signup" : "signin";
    document.getElementById("authTitle").textContent = authMode === "signup" ? "Create Account" : "Sign In to Liquid AI";
    document.getElementById("authNameInput").style.display = authMode === "signup" ? "block" : "none";
    this.textContent = authMode === "signup" ? "Already have an account? Sign In" : "Need an account? Sign Up";
    document.getElementById("authError").textContent = "";
  };

  document.getElementById("signOutBtn").onclick = function() {
    saveState();
    state.currentUser = null;
    state.threads = new Array({ id: "t1", title: "Untitled Session", msgs: new Array() });
    state.pins = new Array();
    state.notes = "";
    state.activeId = "t1";
    applyUserPrefs({});
    saveState(); refreshAuthLabel(); loadActiveThread();
    authModal.classList.remove("open");
  };

  authForm.onsubmit = function(e) {
    e.preventDefault();
    var email = document.getElementById("authEmailInput").value.trim().toLowerCase();
    var pass = document.getElementById("authPassInput").value;
    var name = document.getElementById("authNameInput").value.trim() || email.split("@").at(0);
    var errBox = document.getElementById("authError");
    if (authMode === "signup") {
      if (state.users[email]) { errBox.textContent = "Account already exists. Sign In instead."; return; }
      state.users[email] = { name: name, bio: "Creator", pass: pass, threads: state.threads, pins: state.pins, notes: state.notes, activeId: state.activeId, prefs: getUserPrefsSnapshot() };
      state.currentUser = email;
    } else {
      var acct = state.users[email];
      if (!acct || acct.pass !== pass) { errBox.textContent = "Invalid email or password."; return; }
      state.currentUser = email;
      state.threads = acct.threads && acct.threads.length ? acct.threads : new Array({ id: "t1", title: "Untitled Session", msgs: new Array() });
      state.pins = acct.pins || new Array();
      state.notes = acct.notes || "";
      state.activeId = acct.activeId || state.threads.at(0).id;
      applyUserPrefs(acct.prefs);
    }
    saveState(); refreshAuthLabel(); loadActiveThread();
    authModal.classList.remove("open");
  };
  refreshAuthLabel();
}

/* =========================================================
   2. TABLES, CHARTS, MINI-APPS, STUDIO ART & GPU RAY-TRACER
   ========================================================= */
function renderGlassTable(bubble, headers, rows) {
  var wrap = document.createElement("div");
  wrap.className = "glass-table-wrap";
  var tbl = document.createElement("table");
  tbl.className = "glass-table";
  var thead = document.createElement("thead");
  var trH = document.createElement("tr");
  headers.forEach(function(h) { var th = document.createElement("th"); th.textContent = h; trH.appendChild(th); });
  thead.appendChild(trH);
  tbl.appendChild(thead);

  var tbody = document.createElement("tbody");
  rows.forEach(function(r) {
    var tr = document.createElement("tr");
    r.forEach(function(cell) { var td = document.createElement("td"); td.textContent = cell; tr.appendChild(td); });
    tbody.appendChild(tr);
  });
  tbl.appendChild(tbody);
  wrap.appendChild(tbl);
  bubble.appendChild(wrap);
}

function renderDataChart(bubble, values) {
  var canvas = document.createElement("canvas");
  canvas.width = 440;
  canvas.height = 230;
  canvas.className = "graph-canvas";
  bubble.appendChild(canvas);

  var ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(15, 23, 42, 0.04)";
  ctx.fillRect(0, 0, 440, 230);
  var maxVal = Math.max.apply(null, values) || 1;
  var barW = Math.max(18, Math.floor((380 / values.length) - 10));

  values.forEach(function(val, idx) {
    var bh = Math.round((val / maxVal) * 165);
    var bx = 30 + idx * (barW + 10);
    var by = 195 - bh;
    var grad = ctx.createLinearGradient(0, by, 0, 195);
    grad.addColorStop(0, "#38bdf8");
    grad.addColorStop(1, "#0071e3");
    ctx.fillStyle = grad;
    ctx.fillRect(bx, by, barW, bh);
    ctx.fillStyle = "#475569";
    ctx.font = "600 11px -apple-system, sans-serif";
    ctx.fillText(String(val), bx + 2, by - 5);
  });
}

function renderMiniWidget(bubble, kind) {
  if (kind === "pomodoro") {
    var box = document.createElement("div");
    box.className = "widget-box";
    var timeEl = document.createElement("strong");
    timeEl.style.fontSize = "1.25rem";
    timeEl.textContent = "25:00 — Focus Session";
    var row = document.createElement("div");
    row.className = "widget-row";
    var startB = document.createElement("button"); startB.type = "button"; startB.className = "mini-btn"; startB.textContent = "Start";
    var resetB = document.createElement("button"); resetB.type = "button"; resetB.className = "mini-btn"; resetB.textContent = "Reset";
    var secs = 1500, timer = null;
    function fmt() { var m = Math.floor(secs / 60), s = secs % 60; timeEl.textContent = (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s + " — Focus Session"; }
    startB.onclick = function() {
      if (timer) { clearInterval(timer); timer = null; startB.textContent = "Resume"; return; }
      startB.textContent = "Pause";
      timer = setInterval(function() { if (secs > 0) { secs--; fmt(); } else { clearInterval(timer); } }, 1000);
    };
    resetB.onclick = function() { clearInterval(timer); timer = null; secs = 1500; fmt(); startB.textContent = "Start"; };
    row.appendChild(startB); row.appendChild(resetB);
    box.appendChild(timeEl); box.appendChild(row);
    bubble.appendChild(box);
  } else if (kind === "clock") {
    var grid = document.createElement("div");
    grid.className = "clock-grid";
    var zones = new Array(
      { name: "New York", tz: "America/New_York" },
      { name: "London", tz: "Europe/London" },
      { name: "Tokyo", tz: "Asia/Tokyo" },
      { name: "San Francisco", tz: "America/Los_Angeles" }
    );
    function updateClocks() {
      if (!document.body.contains(grid)) return;
      grid.innerHTML = "";
      zones.forEach(function(z) {
        var cell = document.createElement("div"); cell.className = "clock-cell";
        var tStr = new Date().toLocaleTimeString("en-US", { timeZone: z.tz, hour: "2-digit", minute: "2-digit" });
        cell.innerHTML = "<span>" + z.name + "</span><strong>" + tStr + "</strong>";
        grid.appendChild(cell);
      });
    }
    updateClocks();
    setInterval(updateClocks, 15000);
    bubble.appendChild(grid);
  } else if (kind === "notes") {
    var pad = document.createElement("textarea");
    pad.className = "note-pad";
    pad.value = state.notes || "";
    pad.placeholder = "Type notes here — automatically saved to your Liquid account...";
    pad.oninput = function() { state.notes = pad.value; saveState(); };
    bubble.appendChild(pad);
  } else if (kind === "snake") {
    var c = document.createElement("canvas");
    c.width = 280; c.height = 200; c.className = "graph-canvas";
    bubble.appendChild(c);
    var ctx = c.getContext("2d");
    var snake = new Array({ x: 7, y: 5 }), dir = { x: 1, y: 0 }, food = { x: 11, y: 5 };
    document.addEventListener("keydown", function(e) {
      if (!document.body.contains(c)) return;
      if (e.key === "ArrowUp" && dir.y === 0) dir = { x: 0, y: -1 };
      else if (e.key === "ArrowDown" && dir.y === 0) dir = { x: 0, y: 1 };
      else if (e.key === "ArrowLeft" && dir.x === 0) dir = { x: -1, y: 0 };
      else if (e.key === "ArrowRight" && dir.x === 0) dir = { x: 1, y: 0 };
    });
    var loop = setInterval(function() {
      if (!document.body.contains(c)) { clearInterval(loop); return; }
      var head = { x: (snake.at(0).x + dir.x + 14) % 14, y: (snake.at(0).y + dir.y + 10) % 10 };
      snake.unshift(head);
      if (head.x === food.x && head.y === food.y) food = { x: Math.floor(Math.random() * 14), y: Math.floor(Math.random() * 10) };
      else snake.pop();
      ctx.fillStyle = "#0f172a"; ctx.fillRect(0, 0, 280, 200);
      ctx.fillStyle = "#f43f5e"; ctx.fillRect(food.x * 20 + 2, food.y * 20 + 2, 16, 16);
      ctx.fillStyle = "#38bdf8";
      snake.forEach(function(seg) { ctx.fillRect(seg.x * 20 + 1, seg.y * 20 + 1, 18, 18); });
    }, 150);
  }
}
/* =========================================================
   3. STUDIO ART, GPU RAY-TRACER, TF-IDF, PERIODIC TABLE & STEM
   ========================================================= */
function renderStudioIllustration(bubble, promptText) {
  var canvas = document.createElement("canvas");
  canvas.width = 480; canvas.height = 300; canvas.className = "visual-card-img";
  bubble.appendChild(canvas);
  var ctx = canvas.getContext("2d");
  var low = promptText.toLowerCase();

  var sky = ctx.createLinearGradient(0, 0, 0, 215);
  if (low.indexOf("sunset") !== -1 || low.indexOf("dusk") !== -1) {
    sky.addColorStop(0, "#1e1b4b"); sky.addColorStop(0.5, "#be185d"); sky.addColorStop(1, "#fb923c");
  } else if (low.indexOf("night") !== -1 || low.indexOf("space") !== -1) {
    sky.addColorStop(0, "#020617"); sky.addColorStop(0.6, "#0f172a"); sky.addColorStop(1, "#0284c7");
  } else {
    sky.addColorStop(0, "#0369a1"); sky.addColorStop(0.6, "#38bdf8"); sky.addColorStop(1, "#e0f2fe");
  }
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 480, 300);

  var halo = ctx.createRadialGradient(360, 82, 8, 360, 82, 75);
  halo.addColorStop(0, "rgba(255,251,235,0.95)"); halo.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(360, 82, 75, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = "rgba(30, 41, 59, 0.5)";
  ctx.beginPath(); ctx.moveTo(0, 215); ctx.lineTo(120, 125); ctx.lineTo(240, 190); ctx.lineTo(375, 115); ctx.lineTo(480, 185); ctx.lineTo(480, 215); ctx.fill();

  if (low.indexOf("city") !== -1 || low.indexOf("glass") !== -1 || low.indexOf("skyline") !== -1) {
    for (var b = 0; b < 15; b++) {
      var bx = b * 33, bh = 65 + ((b * 47) % 120);
      ctx.fillStyle = "rgba(15,23,42,0.9)"; ctx.fillRect(bx, 215 - bh, 28, bh);
      ctx.strokeStyle = "rgba(56,189,248,0.55)"; ctx.strokeRect(bx, 215 - bh, 28, bh);
      ctx.fillStyle = "rgba(253,224,71,0.75)";
      for (var wy = 215 - bh + 8; wy < 206; wy += 13) { ctx.fillRect(bx + 5, wy, 5, 6); ctx.fillRect(bx + 17, wy, 5, 6); }
    }
  } else {
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.moveTo(0, 215); ctx.lineTo(85, 145); ctx.lineTo(215, 205); ctx.lineTo(345, 135); ctx.lineTo(480, 200); ctx.lineTo(480, 215); ctx.fill();
  }

  ctx.fillStyle = "rgba(2, 6, 23, 0.92)"; ctx.fillRect(0, 215, 480, 85);
  ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.font = "600 11px -apple-system, sans-serif";
  ctx.fillText("Liquid Studio Art v8.50 • " + promptText.slice(0, 40), 14, 288);
}

function renderGpuRayTracer(bubble) {
  var canvas = document.createElement("canvas");
  canvas.width = 440; canvas.height = 270; canvas.className = "visual-card-img";
  bubble.appendChild(canvas);
  var gl = canvas.getContext("webgl");
  if (!gl) { renderStudioIllustration(bubble, "Glass Orbs Studio"); return; }

  var vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  var fs =
    "precision highp float;uniform vec2 r;uniform float t;" +
    "float map(vec3 p){float d=p.y+1.0;" +
    "vec3 s1=vec3(sin(t)*1.05,0.12+cos(t*1.4)*0.18,3.2+cos(t)*0.7);" +
    "vec3 s2=vec3(-1.15,0.25,3.8);vec3 s3=vec3(1.15,0.3,4.0);" +
    "d=min(d,length(p-s1)-0.85);d=min(d,length(p-s2)-0.75);d=min(d,length(p-s3)-0.75);return d;}" +
    "vec3 norm(vec3 p){vec2 e=vec2(0.002,0.0);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}" +
    "void main(){vec2 uv=(gl_FragCoord.xy*2.0-r)/r.y;vec3 ro=vec3(0.0,0.45,0.0);vec3 rd=normalize(vec3(uv,1.45));" +
    "vec3 col=vec3(0.0);vec3 att=vec3(1.0);" +
    "for(int b=0;b<3;b++){float d=0.0;for(int i=0;i<64;i++){float h=map(ro+rd*d);if(h<0.002||d>20.0)break;d+=h;}" +
    "if(d<20.0){vec3 p=ro+rd*d;vec3 n=norm(p);vec3 l=normalize(vec3(0.6,0.85,-0.5));" +
    "float diff=max(dot(n,l),0.0);float spec=pow(max(dot(reflect(-l,n),-rd),0.0),32.0);" +
    "vec3 base=(p.y<-0.99)?vec3(0.12,0.16,0.24)*(0.6+0.4*mod(floor(p.x*2.0)+floor(p.z*2.0),2.0)):vec3(0.22,0.68,0.98);" +
    "col+=att*(base*diff+vec3(1.0)*spec*0.9);att*=0.52;ro=p+n*0.01;rd=reflect(rd,n);}else{" +
    "col+=att*mix(vec3(0.04,0.08,0.18),vec3(0.35,0.72,1.0),max(rd.y,0.0));break;}}" +
    "gl_FragColor=vec4(pow(col,vec3(0.4545)),1.0);}";

  function comp(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  var prog = gl.createProgram();
  gl.attachShader(prog, comp(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, comp(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog); gl.useProgram(prog);

  var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(new Array(-1, -1, 1, -1, -1, 1, 1, 1)), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var uRes = gl.getUniformLocation(prog, "r"), uTime = gl.getUniformLocation(prog, "t"), start = performance.now();

  function frame(now) {
    if (!document.body.contains(canvas)) return;
    gl.uniform2f(uRes, canvas.width, canvas.height); gl.uniform1f(uTime, (now - start) * 0.001);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

var periodicTable = {
  "1": { s: "H", n: "Hydrogen", m: "1.008", c: "Nonmetal" },
  "2": { s: "He", n: "Helium", m: "4.0026", c: "Noble Gas" },
  "6": { s: "C", n: "Carbon", m: "12.011", c: "Nonmetal" },
  "7": { s: "N", n: "Nitrogen", m: "14.007", c: "Nonmetal" },
  "8": { s: "O", n: "Oxygen", m: "15.999", c: "Nonmetal" },
  "11": { s: "Na", n: "Sodium", m: "22.990", c: "Alkali Metal" },
  "13": { s: "Al", n: "Aluminum", m: "26.982", c: "Post-Transition Metal" },
  "14": { s: "Si", n: "Silicon", m: "28.085", c: "Metalloid" },
  "17": { s: "Cl", n: "Chlorine", m: "35.45", c: "Halogen" },
  "26": { s: "Fe", n: "Iron", m: "55.845", c: "Transition Metal" },
  "29": { s: "Cu", n: "Copper", m: "63.546", c: "Transition Metal" },
  "47": { s: "Ag", n: "Silver", m: "107.87", c: "Transition Metal" },
  "74": { s: "W", n: "Tungsten", m: "183.84", c: "Transition Metal" },
  "79": { s: "Au", n: "Gold", m: "196.97", c: "Transition Metal" },
  "80": { s: "Hg", n: "Mercury", m: "200.59", c: "Transition Metal" },
  "82": { s: "Pb", n: "Lead", m: "207.2", c: "Post-Transition Metal" },
  "92": { s: "U", n: "Uranium", m: "238.03", c: "Actinide" }
};

function queryPeriodicTable(qLow) {
  for (var num in periodicTable) {
    var el = periodicTable[num];
    if (qLow.indexOf(el.n.toLowerCase()) !== -1 || qLow === "element " + num || qLow === "symbol " + el.s.toLowerCase()) {
      return "**Periodic Table — " + el.n + " (`" + el.s + "`):**\n• **Atomic Number:** `" + num + "`\n• **Atomic Mass:** `" + el.m + " u`\n• **Category:** " + el.c;
    }
  }
  return null;
}

function searchUploadedDocTfIdf(query) {
  if (!uploadedDoc || !uploadedDoc.content) return null;
  var sentences = uploadedDoc.content.replace(/\s+/g, " ").split(". ").filter(function(s) { return s.length > 10; });
  var qWords = query.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(" ").filter(function(w) { return w.length > 2; });
  if (!qWords.length || !sentences.length) return null;

  var scored = sentences.map(function(s) {
    var sLow = s.toLowerCase(), score = 0;
    qWords.forEach(function(qw) {
      if (sLow.indexOf(qw) !== -1) score += (1 + Math.log(sentences.length / (1 + sentences.filter(function(x) { return x.toLowerCase().indexOf(qw) !== -1; }).length)));
    });
    return { text: s, score: score };
  });
  scored.sort(function(a, b) { return b.score - a.score; });
  if (scored.at(0) && scored.at(0).score > 0.5) {
    var top = scored.slice(0, 3).filter(function(x) { return x.score > 0; }).map(function(x) { return x.text; }).join(". ");
    return "**From `" + uploadedDoc.name + "` (TF-IDF Match):**\n" + (top.slice(-1) === "." ? top : top + ".");
  }
  return null;
}

function differentiatePolynomial(polyStr) {
  var terms = polyStr.split(" ").join("").split("-").join("+-").split("+").filter(Boolean);
  var out = new Array();
  for (var i = 0; i < terms.length; i++) {
    var t = terms.at(i);
    if (t.indexOf("x") === -1) continue;
    var p = t.split("x");
    var c = (p.at(0) === "" || p.at(0) === "+") ? 1 : (p.at(0) === "-" ? -1 : parseFloat(p.at(0)));
    var e = (p.at(1) && p.at(1).indexOf("^") === 0) ? parseFloat(p.at(1).slice(1)) : 1;
    if (isNaN(c) || isNaN(e)) return null;
    var nc = Number((c * e).toFixed(6)), ne = Number((e - 1).toFixed(6));
    if (nc === 0) continue;
    out.push(ne === 0 ? String(nc) : (ne === 1 ? nc + "x" : nc + "x^" + ne));
  }
  return out.length ? out.join(" + ").split("+ -").join("- ") : "0";
}
  
function solveLocalMath(input) {
  var low = input.toLowerCase().trim();
    var unitMatch = low.match(/^(-?\d+(?:\.\d+)?)\s*°?\s*(f|fahrenheit|c|celsius|km|kilometers|mi|miles|lbs|pounds|kg|kilograms|gb|mb|hours|hrs|minutes|mins)\s+(?:to|in)\s+°?\s*(f|fahrenheit|c|celsius|km|kilometers|mi|miles|lbs|pounds|kg|kilograms|gb|mb|seconds|secs|minutes|mins)$/);
  if (unitMatch) {
    var val = parseFloat(unitMatch.at(1)), u1 = unitMatch.at(2), u2 = unitMatch.at(3), out = null;
    if ((u1 === "f" || u1 === "fahrenheit") && (u2 === "c" || u2 === "celsius")) out = ((val - 32) * 5 / 9).toFixed(2) + " °C";
    else if ((u1 === "c" || u1 === "celsius") && (u2 === "f" || u2 === "fahrenheit")) out = ((val * 9 / 5) + 32).toFixed(2) + " °F";
    else if ((u1 === "km" || u1 === "kilometers") && (u2 === "mi" || u2 === "miles")) out = (val * 0.621371).toFixed(3) + " miles";
    else if ((u1 === "mi" || u1 === "miles") && (u2 === "km" || u2 === "kilometers")) out = (val * 1.60934).toFixed(3) + " km";
    else if ((u1 === "lbs" || u1 === "pounds") && (u2 === "kg" || u2 === "kilograms")) out = (val * 0.453592).toFixed(3) + " kg";
    else if ((u1 === "kg" || u1 === "kilograms") && (u2 === "lbs" || u2 === "pounds")) out = (val * 2.20462).toFixed(3) + " lbs";
    else if (u1 === "gb" && u2 === "mb") out = (val * 1024).toLocaleString() + " MB";
    else if (u1 === "mb" && u2 === "gb") out = (val / 1024).toFixed(4) + " GB";
    else if ((u1 === "hours" || u1 === "hrs") && (u2 === "seconds" || u2 === "secs")) out = (val * 3600).toLocaleString() + " seconds";
    else if ((u1 === "minutes" || u1 === "mins") && (u2 === "seconds" || u2 === "secs")) out = (val * 60).toLocaleString() + " seconds";
    if (out) return "**Unit Conversion:** `" + val + " " + u1 + "` = **`" + out + "`**";
  }

  var baseMatch = low.match(/(?:convert\s+)?(\d+)\s+to\s+(binary|hex|hexadecimal|octal)/);
  if (baseMatch) {
    var n = parseInt(baseMatch.at(1), 10), mode = baseMatch.at(2);
    var res = mode === "binary" ? n.toString(2) : (mode === "octal" ? n.toString(8) : n.toString(16).toUpperCase());
    return "**Base Conversion:** `" + n + "` in " + mode + " = `" + res + "`";
  }
  if (/(mean|median|std dev|standard deviation)\s+of\s+/i.test(low)) {
    var m = low.match(/-?\d+(?:\.\d+)?/g);
    if (m && m.length >= 2) {
      var nums = m.map(Number).sort(function(a, b) { return a - b; });
      var mean = nums.reduce(function(a, b) { return a + b; }, 0) / nums.length;
      var mid = Math.floor(nums.length / 2);
      var median = nums.length % 2 ? nums.at(mid) : (nums.at(mid - 1) + nums.at(mid)) / 2;
      var sd = Math.sqrt(nums.reduce(function(a, v) { return a + Math.pow(v - mean, 2); }, 0) / nums.length);
      return "**Statistics (`n=" + nums.length + "`):** Mean `" + mean.toFixed(3) + "` • Median `" + median + "` • Std Dev `" + sd.toFixed(3) + "`";
    }
  }
  var derivRegex = new RegExp("(?:derivative of|differentiate|d/dx)\\s*\\(?([0-9x+^.\\s-]+)\\)?");
  var derivMatch = low.match(derivRegex);
  if (derivMatch) {
    var d = differentiatePolynomial(derivMatch.at(1));
    if (d !== null) return "**Symbolic Derivative (`d/dx`):** `f'(x) = " + d + "`";
  }
  var ohmMatch = low.match(/ohm'?s?\s*law\s+(\d+(?:\.\d+)?)\s*v\s+(\d+(?:\.\d+)?)\s*a/);
  if (ohmMatch) {
    var v = parseFloat(ohmMatch.at(1)), a = parseFloat(ohmMatch.at(2));
    return "**Ohm's Law (`V = IR`):** Resistance `" + (v / a).toFixed(3) + " Ω` • Power `" + (v * a).toFixed(3) + " W`";
  }
  if (low.indexOf("e=mc2") !== -1 || low.indexOf("e = mc^2") !== -1) {
    return "**Einstein (`E = mc²`):** `1 kg = 8.98755 × 10¹⁶ Joules` (`c = 299,792,458 m/s`)";
  }
  var expr = low.split("solve").join("").split("calculate").join("").split("what is").join("").split("?").join("").split("×").join("*").split("÷").join("/").split("^").join("**").trim();
  if (/[0-9]/.test(expr) && /[+*/%-]/.test(expr) && expr.indexOf("=") === -1) {
    try {
      var ans = Function('"use strict"; return (' + expr + ")")();
      if (typeof ans === "number" && isFinite(ans)) return "**Result:** `" + Number(ans.toFixed(8)) + "`";
    } catch (e) {}
  }
  return null;
}

/* =========================================================
   4. LIVE APIS, GRAPHER, QUIZ & QUERY ROUTER
   ========================================================= */
function speakText(text) {
  if (!voiceEnabled || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  var clean = text.split("*").join("").split("`").join("");
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(clean.slice(0, 320)));
}

function cleanSentences(rawText, maxSentences) {
  if (!rawText) return "";
  var parts = rawText.replace(/\s+/g, " ").trim().split(". ");
  var picked = parts.slice(0, maxSentences).join(". ");
  return picked && picked.slice(-1) !== "." ? picked + "." : picked;
}

function extractMatchingSentences(fullText, questionLow, count) {
  var sentences = fullText.split(". ");
  var stop = new Array("what", "when", "where", "who", "why", "how", "is", "are", "was", "were", "the", "a", "an", "in", "on", "of", "to", "for", "and", "there", "chance", "will", "win", "does", "did", "can", "could", "about", "tell", "me");
  var qWords = questionLow.replace(/[^a-z0-9\s]/g, "").split(" ").filter(function(w) { return w.length > 2 && stop.indexOf(w) === -1; });
  if (!qWords.length) return cleanSentences(fullText, count);

  var scored = sentences.map(function(s) {
    var sLow = s.toLowerCase(), score = 0;
    qWords.forEach(function(qw) { if (sLow.indexOf(qw) !== -1) score += 2; });
    if (/(born|19\d\d|20\d\d|won|award|champion|record|ballon|invented|discovered)/i.test(sLow)) score += 1;
    return { text: s, score: score };
  });
  scored.sort(function(a, b) { return b.score - a.score; });
  if (scored.at(0) && scored.at(0).score > 0) {
    var top = scored.slice(0, count).filter(function(x) { return x.score > 0; }).map(function(x) { return x.text; }).join(". ");
    return top.slice(-1) === "." ? top : top + ".";
  }
  return cleanSentences(fullText, count);
}

async function queryDeepWikipedia(searchPhrase, originalQuestion, lockSubject) {
  var q = lockSubject || searchPhrase;
  var sData = await getJsonFast(u(["en", "wikipedia", "org"], ["w", "api.php"]) + "?action=query&list=search&srsearch=" + encodeURIComponent(q) + "&srlimit=3&format=json&origin=*", 3500);
  if (!sData || !sData.query || !sData.query.search || !sData.query.search.length) return null;

  var bestTitle = sData.query.search.at(0).title;
  var pUrl = u(["en", "wikipedia", "org"], ["w", "api.php"]) + "?action=query&titles=" + encodeURIComponent(bestTitle) + "&" + "prop=extracts|pageimages&pithumbsize=440&exchars=2800&explaintext=true&format=json&origin=*";
  var pData = await getJsonFast(pUrl, 3500);
  if (!pData || !pData.query || !pData.query.pages) return null;

  var page = pData.query.pages[Object.keys(pData.query.pages).at(0)];
  if (!page || !page.extract) return null;

  lastDeepExtract = page.extract;
  if (!lockSubject) lastSubjectTitle = page.title;

  var fullText = page.extract.replace(/\s+/g, " ").trim();
  var isShortLookup = originalQuestion.trim().split(" ").length <= 4;
  return {
    title: page.title,
    text: isShortLookup ? cleanSentences(fullText, 3) : extractMatchingSentences(fullText, originalQuestion.toLowerCase(), 3),
    fullText: fullText,
    img: page.thumbnail ? page.thumbnail.source : null,
    source: { label: "Wikipedia: " + page.title, url: u(["en", "wikipedia", "org"], ["wiki", encodeURIComponent(page.title.replace(/ /g, "_"))]) }
  };
}

function renderGraphWidget(bubble, exprStr) {
  var canvas = document.createElement("canvas");
  canvas.width = 420; canvas.height = 240; canvas.className = "graph-canvas";
  bubble.appendChild(canvas);
  var ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(15, 23, 42, 0.04)"; ctx.fillRect(0, 0, 420, 240);
  ctx.strokeStyle = "rgba(100, 116, 139, 0.35)";
  ctx.beginPath(); ctx.moveTo(0, 120); ctx.lineTo(420, 120); ctx.moveTo(210, 0); ctx.lineTo(210, 240); ctx.stroke();

  var jsExpr = exprStr.toLowerCase().split("^").join("**").split("sin(").join("Math.sin(").split("cos(").join("Math.cos(").split("tan(").join("Math.tan(").split("sqrt(").join("Math.sqrt(");
  ctx.strokeStyle = "#0071e3"; ctx.lineWidth = 2.5; ctx.beginPath();
  var started = false;
  for (var px = 0; px <= 420; px += 2) {
    var x = (px - 210) / 24;
    try {
      var y = Function("x", '"use strict"; return (' + jsExpr + ");")(x);
      if (typeof y === "number" && isFinite(y)) {
        var py = 120 - y * 24;
        if (!started) { ctx.moveTo(px, py); started = true; } else { ctx.lineTo(px, py); }
      }
    } catch (e) {}
  }
  ctx.stroke();
}

function renderQuizCards(bubble, title, sentences) {
  sentences.slice(0, 3).forEach(function(s, idx) {
    var card = document.createElement("div"); card.className = "quiz-card";
    var q = document.createElement("strong"); q.textContent = "Flashcard " + (idx + 1) + " (" + title + ") — Click to reveal";
    var a = document.createElement("div"); a.style.display = "none"; a.textContent = s.slice(-1) === "." ? s : s + ".";
    card.onclick = function() { a.style.display = a.style.display === "none" ? "block" : "none"; };
    card.appendChild(q); card.appendChild(a); bubble.appendChild(card);
  });
}

async function generateIntelligentAnswer(rawQuery) {
  var cleaned = rawQuery.trim();
  var hasPronoun = Boolean(lastSubjectTitle && /\b(he|she|it|they|him|her)\b/i.test(cleaned));
  if (hasPronoun) cleaned = cleaned.replace(/\b(he|she|it|they|him|her)\b/gi, lastSubjectTitle);
  var low = cleaned.toLowerCase();

  if (low === "pomodoro" || low === "timer") return { text: "**Pomodoro Focus Timer:**", widget: "pomodoro" };
  if (low === "clock" || low === "world clock") return { text: "**Live World Clock:**", widget: "clock" };
  if (low === "notes" || low === "sticky notes") return { text: "**Synced Workspace Sticky Notes:**", widget: "notes" };
  if (low === "snake") return { text: "**Mini Snake (Use Arrow Keys):**", widget: "snake" };

  if (low.indexOf("chart ") === 0) {
    var nums = cleaned.match(/-?\d+(?:\.\d+)?/g);
    if (nums && nums.length >= 2) return { text: "**Animated Data Chart:**", chartVals: nums.map(Number) };
  }

  if (low.indexOf("graph ") === 0 || low.indexOf("plot ") === 0) {
    var fn = cleaned.replace(/^(graph|plot)\s+/i, "").trim();
    return { text: "**Interactive Function Plot (`y = " + fn + "`):**", graphExpr: fn };
  }

  if (low.indexOf("raytrace") === 0) return { text: "**GPU Real-Time Ray-Tracer (`60 FPS WebGL`):**", useGpu: true };

  if (/^(generate|create|draw|make)\s+/i.test(low)) {
    var prompt = cleaned.replace(/^(generate|create|draw|make)\s+(an?\s+)?(image|picture|art|scene|illustration)?\s*(of\s+)?/i, "").trim() || "Futuristic Glass City at Sunset";
    return { text: "**Studio Artwork (`v8.50`):** `" + prompt + "`", artPrompt: prompt };
  }

  if (low.indexOf("weather") !== -1) {
    var city = cleaned.replace(/^(what is the |check )?weather\s*(in|for)?\s*/i, "").replace(/[?.!]+$/g, "").trim() || "New York";
    var geo = await getJsonFast(u(["geocoding-api", "open-meteo", "com"], ["v1", "search"]) + "?name=" + encodeURIComponent(city) + "&count=1", 3000);
    if (geo && geo.results && geo.results.length) {
      var loc = geo.results.at(0);
      var w = await getJsonFast(u(["api", "open-meteo", "com"], ["v1", "forecast"]) + "?latitude=" + loc.latitude + "&longitude=" + loc.longitude + "&current_weather=true&temperature_unit=fahrenheit", 3000);
      if (w && w.current_weather) {
        return {
          text: "**" + loc.name + " Live Weather:** `" + w.current_weather.temperature + "°F` • Wind `" + w.current_weather.windspeed + " mph`",
          sources: new Array({ label: "Open-Meteo Live", url: u(["open-meteo", "com"], [""]) })
        };
      }
    }
  }

  if (low.indexOf("define ") === 0) {
    var word = cleaned.replace(/^define\s+/i, "").replace(/[^a-zA-Z-]/g, "").toLowerCase();
    var d = await getJsonFast(u(["api", "dictionaryapi", "dev"], ["api", "v2", "entries", "en", word]), 3000);
    if (d && Array.isArray(d) && d.length) {
      var m = d.at(0).meanings.at(0);
      return { text: "**Dictionary — `" + d.at(0).word + "` (" + m.partOfSpeech + "):** " + m.definitions.at(0).definition };
    }
  }

  if (low.indexOf("quiz ") === 0 || low.indexOf("flashcards ") === 0) {
    var topic = cleaned.replace(/^(quiz|flashcards)\s+(me\s+on\s+|on\s+|about\s+)?/i, "").trim();
    var qWiki = await queryDeepWikipedia(topic, topic, null);
    if (qWiki) {
      return {
        text: "**Interactive Study Flashcards — " + qWiki.title + "**",
        quizData: { title: qWiki.title, sentences: qWiki.fullText.split(". ").filter(function(s) { return s.length > 25; }) },
        sources: new Array(qWiki.source)
      };
    }
  }

  if (low.indexOf("compare ") === 0 || low.indexOf("difference between ") === 0) {
    var pairStr = cleaned.replace(/^(compare|difference between|what is the difference between)\s+/i, "").replace(/[?.!]+$/g, "");
    var items = pairStr.split(/\s+and\s+|\s+vs\.?\s+/i);
    if (items.length === 2) {
      var pair = await Promise.all(new Array(queryDeepWikipedia(items.at(0).trim(), cleaned, null), queryDeepWikipedia(items.at(1).trim(), cleaned, null)));
      if (pair.at(0) && pair.at(1)) {
        var tA = pair.at(0).title, tB = pair.at(1).title;
        return {
          text: "**Side-by-Side Comparison Table:**",
          table: { headers: new Array("Attribute", tA, tB), rows: new Array(new Array("Overview", pair.at(0).text, pair.at(1).text)) },
          sources: new Array(pair.at(0).source, pair.at(1).source)
        };
      }
    }
  }

  if (/(bitcoin|btc|ethereum|eth|solana|sol)/i.test(low)) {
    var pairSym = low.indexOf("eth") !== -1 ? "ETH-USD" : (low.indexOf("sol") !== -1 ? "SOL-USD" : "BTC-USD");
    var cb = await getJsonFast(u(["api", "coinbase", "com"], ["v2", "prices", pairSym, "spot"]), 3000);
    if (cb && cb.data && cb.data.amount) {
      return { text: "**" + pairSym + " Live Market Spot:** `$" + parseFloat(cb.data.amount).toLocaleString("en-US", { minimumFractionDigits: 2 }) + " USD`", sources: new Array({ label: "Coinbase Live", url: u(["www", "coinbase", "com"], [""]) }) };
    }
  }

  var wantsImg = low.indexOf("show me") === 0 || low.indexOf("picture of") === 0;
  var subject = cleaned.replace(/^(can you |please |show me |picture of |tell me |explain |what is |who is |who was |when was )/gi, "").replace(/[?.!]+$/g, "").trim();
  if (!subject) return null;

  var wiki = await queryDeepWikipedia(subject, cleaned, hasPronoun ? lastSubjectTitle : null);
  if (wiki) {
    return { text: "**" + wiki.title + "**\n" + wiki.text, img: wantsImg ? wiki.img : null, sources: new Array(wiki.source) };
  }
  return null;
}
/* =========================================================
   5. RENDERER, SHARE LINKS, SPOTLIGHT (CTRL+K) & CONTROLS
   ========================================================= */
function drawMessage(text, who, opts) {
  opts = opts || {};
  var displayText = text;
  if (who === "bot" && text.indexOf("Thinking") === -1) {
    var p = personas.at(state.personaIdx || 0);
    if (p && p.prefix && displayText.indexOf(p.prefix) !== 0) displayText = p.prefix + displayText;
  }

  var row = document.createElement("div");
  row.className = "msg " + who;
  var bub = document.createElement("div");
  bub.className = "bubble";

  var safe = displayText.split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;");
  var b = safe.split("**");
  for (var i = 1; i < b.length; i += 2) {
    var segB = b.at(i);
    b[i] = "<strong>" + segB + "</strong>";
  }
  var c = b.join("").split("`");
  for (var j = 1; j < c.length; j += 2) {
    var segC = c.at(j);
    c[j] = "<code>" + segC + "</code>";
  }
  bub.innerHTML = c.join("");

  if (opts.table) renderGlassTable(bub, opts.table.headers, opts.table.rows);
  else if (opts.chartVals) renderDataChart(bub, opts.chartVals);
  else if (opts.widget) renderMiniWidget(bub, opts.widget);
  else if (opts.useGpu) renderGpuRayTracer(bub);
  else if (opts.artPrompt) renderStudioIllustration(bub, opts.artPrompt);
  else if (opts.graphExpr) renderGraphWidget(bub, opts.graphExpr);
  else if (opts.quizData) renderQuizCards(bub, opts.quizData.title, opts.quizData.sentences);
  else if (opts.img) {
    var img = document.createElement("img");
    img.src = opts.img;
    img.className = "visual-card-img";
    bub.appendChild(img);
  }

  if (opts.sources && opts.sources.length) {
    var sStrip = document.createElement("div");
    sStrip.className = "source-strip";
    opts.sources.forEach(function(src) {
      var a = document.createElement("a");
      a.className = "source-pill"; a.href = src.url; a.target = "_blank"; a.rel = "noopener"; a.textContent = src.label;
      sStrip.appendChild(a);
    });
    bub.appendChild(sStrip);
  }

  if (who === "bot" && text.indexOf("Thinking") === -1) {
    var bar = document.createElement("div");
    bar.className = "bubble-actions";

    var copyBtn = document.createElement("button");
    copyBtn.type = "button"; copyBtn.className = "act-chip"; copyBtn.textContent = "Copy";
    copyBtn.onclick = function() {
      navigator.clipboard.writeText(text);
      copyBtn.textContent = "Copied";
      setTimeout(function() { copyBtn.textContent = "Copy"; }, 1200);
    };

    var pinBtn = document.createElement("button");
    pinBtn.type = "button"; pinBtn.className = "act-chip"; pinBtn.textContent = "Pin";
    pinBtn.onclick = function() {
      state.pins.unshift(text);
      saveState(); renderPinnedList();
      pinBtn.textContent = "Pinned";
      setTimeout(function() { pinBtn.textContent = "Pin"; }, 1200);
    };

    var shareBtn = document.createElement("button");
    shareBtn.type = "button"; shareBtn.className = "act-chip"; shareBtn.textContent = "Share";
    shareBtn.onclick = function() {
      var payload = encodeURIComponent(btoa(unescape(encodeURIComponent(text.slice(0, 600)))));
      var link = window.location.origin + window.location.pathname + "#share=" + payload;
      navigator.clipboard.writeText(link);
      shareBtn.textContent = "Link Copied";
      setTimeout(function() { shareBtn.textContent = "Share"; }, 1400);
    };

    bar.appendChild(copyBtn);
    bar.appendChild(pinBtn);
    bar.appendChild(shareBtn);
    bub.appendChild(bar);
  }

  row.appendChild(bub);
  chatStream.appendChild(row);
  chatStream.scrollTop = chatStream.scrollHeight;
  return bub;
}

function renderPinnedList() {
  var box = document.getElementById("pinnedList");
  if (!box) return;
  box.innerHTML = "";
  if (!state.pins.length) {
    var empty = document.createElement("span");
    empty.style.cssText = "color:var(--ink-3);font-size:0.74rem;";
    empty.textContent = "No pinned items";
    box.appendChild(empty);
    return;
  }
  state.pins.forEach(function(pText, idx) {
    var card = document.createElement("div");
    card.className = "pin-card";
    var sp = document.createElement("span"); sp.textContent = pText.replace(/[*`]/g, ""); sp.onclick = function() { drawMessage(pText, "bot"); };
    var rm = document.createElement("button"); rm.type = "button"; rm.className = "thread-del-btn"; rm.textContent = "×";
    rm.onclick = function(e) { e.stopPropagation(); state.pins.splice(idx, 1); saveState(); renderPinnedList(); };
    card.appendChild(sp); card.appendChild(rm);
    box.appendChild(card);
  });
}

function renderSidebar() {
  var list = document.getElementById("threadList");
  if (!list) return;
  list.innerHTML = "";
  state.threads.forEach(function(th) {
    var row = document.createElement("div");
    row.className = "thread-row" + (th.id === state.activeId ? " active" : "");
    var btn = document.createElement("button"); btn.type = "button"; btn.className = "thread-title-btn"; btn.textContent = th.title;
    btn.onclick = function() { state.activeId = th.id; saveState(); loadActiveThread(); };
        btn.ondblclick = function(e) {
      e.stopPropagation();
      var nextName = prompt("Rename session:", th.title);
      if (nextName && nextName.trim()) { th.title = nextName.trim().slice(0, 32); saveState(); renderSidebar(); }
    };

    var del = document.createElement("button"); del.type = "button"; del.className = "thread-del-btn"; del.textContent = "×";
    del.onclick = function(e) {
      e.stopPropagation();
      state.threads = state.threads.filter(function(t) { return t.id !== th.id; });
      if (!state.threads.length) state.threads.push({ id: "t" + Date.now(), title: "Untitled Session", msgs: new Array() });
      if (state.activeId === th.id) state.activeId = state.threads.at(0).id;
      saveState(); loadActiveThread();
    };
    row.appendChild(btn); row.appendChild(del);
    list.appendChild(row);
  });
  renderPinnedList();
}

function loadActiveThread() {
  chatStream.innerHTML = "";
  var th = getActiveThread();
  var welcome = document.getElementById("welcomeState");
  if (!th.msgs.length) {
    if (welcome) welcome.style.display = "block";
  } else {
    if (welcome) welcome.style.display = "none";
    th.msgs.forEach(function(m) { drawMessage(m.text, m.who, m.opts || {}); });
  }
  renderSidebar();
}

async function handleSend(rawText) {
  var clean = rawText.trim();
  if (!clean) return;
  var slashMenu = document.getElementById("slashMenu");
  if (slashMenu) slashMenu.classList.remove("open");
  var welcome = document.getElementById("welcomeState");
  if (welcome) welcome.style.display = "none";

  var th = getActiveThread();
  if (th.title === "Untitled Session") th.title = clean.slice(0, 26);
  th.msgs.push({ who: "user", text: clean });
  drawMessage(clean, "user");
  renderSidebar();

  var norm = clean.indexOf("/") === 0 ? clean.slice(1) : clean;
  if (norm.toLowerCase() === "help") {
    var hTxt = "**Liquid AI v8.50 Capabilities**\n• **Comparison Tables & Charts:** `compare nuclear fission and fusion`, `chart 14, 28, 19, 42, 55`\n• **Workspace Mini-Apps:** `pomodoro`, `clock`, `notes`, `snake`\n• **TF-IDF & CSV Table Upload:** Click the paperclip to attach `.csv`, `.txt`, `.md`, or `.json` files\n• **Periodic Table & Calculus:** `element Gold`, `derivative of 3x^4 - 5x^2`, `graph sin(x) * 2`\n• **Share & Search:** Click **Share** on any response or press **Ctrl+K** to search";
    th.msgs.push({ who: "bot", text: hTxt }); saveState(); drawMessage(hTxt, "bot"); return;
  }
  if (norm.toLowerCase() === "keys" || norm === "?") {
    var kOpts = {
      table: {
        headers: new Array("Shortcut / Command", "Action"),
        rows: new Array(
          new Array("Ctrl + K / Cmd + K", "Open Spotlight Quick Search"),
          new Array("Up Arrow (↑) in input", "Recall previous prompt"),
          new Array("Double-click session title", "Rename session in sidebar"),
          new Array("/ (Slash)", "Open interactive command menu"),
          new Array("Arrow Keys (in /snake)", "Steer mini Snake game")
        )
      }
    };
    var kTxt = "**Keyboard Shortcuts & Quick Gestures (`v8.51`):**";
    th.msgs.push({ who: "bot", text: kTxt, opts: kOpts }); saveState(); drawMessage(kTxt, "bot", kOpts); return;
  }

  var thinking = drawMessage("Thinking...", "bot");
  try {
    var docAns = searchUploadedDocTfIdf(norm);
    if (docAns) {
      th.msgs.push({ who: "bot", text: docAns }); saveState();
      if (thinking && thinking.parentNode) thinking.parentNode.remove();
      drawMessage(docAns, "bot"); speakText(docAns); return;
    }

    var elAns = queryPeriodicTable(norm.toLowerCase());
    if (elAns) {
      th.msgs.push({ who: "bot", text: elAns }); saveState();
      if (thinking && thinking.parentNode) thinking.parentNode.remove();
      drawMessage(elAns, "bot"); speakText(elAns); return;
    }

    var mathAns = solveLocalMath(norm);
    if (mathAns) {
      th.msgs.push({ who: "bot", text: mathAns }); saveState();
      if (thinking && thinking.parentNode) thinking.parentNode.remove();
      drawMessage(mathAns, "bot"); speakText(mathAns); return;
    }

    var res = await generateIntelligentAnswer(norm);
    var outText = res ? res.text : "Try typing `/` for commands, pressing `Ctrl+K` to search, or asking about any topic!";
    th.msgs.push({ who: "bot", text: outText, opts: res || {} });
    saveState();
    if (thinking && thinking.parentNode) thinking.parentNode.remove();
    drawMessage(outText, "bot", res || {});
    speakText(outText);
  } catch (err) {
    if (thinking && thinking.parentNode) thinking.parentNode.remove();
    drawMessage("**Recovered:** `" + err.message + "`", "bot");
  }
}

/* =========================================================
   6. SPOTLIGHT (CTRL+K), CSV PARSER, CONTROLS & RELEASE NOTES
   ========================================================= */
var spotlightModal = document.getElementById("spotlightModal");
var spotlightBtn = document.getElementById("spotlightBtn");
var spotlightInput = document.getElementById("spotlightInput");
var spotlightResults = document.getElementById("spotlightResults");

function openSpotlight() {
  if (!spotlightModal) return;
  spotlightModal.classList.add("open");
  if (spotlightInput) { spotlightInput.value = ""; spotlightInput.focus(); }
  renderSpotlightList("");
}

function renderSpotlightList(q) {
  if (!spotlightResults) return;
  spotlightResults.innerHTML = "";
  var low = q.toLowerCase().trim();
  var items = new Array(
    { label: "Command: /compare nuclear fission and fusion", run: function() { handleSend("/compare nuclear fission and fusion"); } },
    { label: "Command: /chart 14, 28, 19, 42, 55, 68", run: function() { handleSend("/chart 14, 28, 19, 42, 55, 68"); } },
    { label: "Mini-App: Pomodoro Focus Timer", run: function() { handleSend("/pomodoro"); } },
    { label: "Mini-App: Live World Clock", run: function() { handleSend("/clock"); } },
    { label: "Mini-App: Synced Sticky Notes", run: function() { handleSend("/notes"); } },
    { label: "Mini-App: Play Mini Snake", run: function() { handleSend("/snake"); } }
  );
  state.threads.forEach(function(th) {
    items.push({ label: "Session: " + th.title, run: function() { state.activeId = th.id; saveState(); loadActiveThread(); } });
  });
  state.pins.forEach(function(p) {
    items.push({ label: "Pinned: " + p.replace(/[*`]/g, "").slice(0, 52), run: function() { drawMessage(p, "bot"); } });
  });

  items.filter(function(it) { return !low || it.label.toLowerCase().indexOf(low) !== -1; }).slice(0, 10).forEach(function(it) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pop-action";
    btn.style.width = "100%";
    btn.textContent = it.label;
    btn.onclick = function() { spotlightModal.classList.remove("open"); it.run(); };
    spotlightResults.appendChild(btn);
  });
}

if (spotlightBtn) spotlightBtn.onclick = openSpotlight;
if (spotlightInput) spotlightInput.oninput = function() { renderSpotlightList(this.value); };
var closeSpotlightBtn = document.getElementById("closeSpotlightBtn");
if (closeSpotlightBtn && spotlightModal) closeSpotlightBtn.onclick = function() { spotlightModal.classList.remove("open"); };
if (spotlightModal) spotlightModal.onclick = function(e) { if (e.target === spotlightModal) spotlightModal.classList.remove("open"); };

document.addEventListener("keydown", function(e) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openSpotlight();
  }
});

if (chatForm) chatForm.onsubmit = function(e) { e.preventDefault(); var v = userInput.value; userInput.value = ""; handleSend(v); };

var slashMenu = document.getElementById("slashMenu");
if (userInput && slashMenu) {
  userInput.oninput = function() { slashMenu.classList.toggle("open", userInput.value.trim().indexOf("/") === 0); };
  slashMenu.onclick = function(e) {
    var btn = e.target.closest("button");
    if (btn) { userInput.value = ""; slashMenu.classList.remove("open"); handleSend(btn.getAttribute("data-cmd")); }
  };
}

var quickBar = document.getElementById("quickBar");
if (quickBar) quickBar.onclick = function(e) { if (e.target.tagName === "BUTTON") handleSend(e.target.getAttribute("data-q")); };

var controlsBtn = document.getElementById("controlsBtn");
var controlsPopover = document.getElementById("controlsPopover");
if (controlsBtn && controlsPopover) {
  controlsBtn.onclick = function(e) { e.stopPropagation(); controlsPopover.classList.toggle("open"); };
  document.addEventListener("click", function(e) { if (!controlsPopover.contains(e.target) && e.target !== controlsBtn) controlsPopover.classList.remove("open"); });
}

var gpuBtn = document.getElementById("gpuBtn");
if (gpuBtn) gpuBtn.onclick = function() {
  gpuQuality = gpuQuality === "Ultra" ? "High" : (gpuQuality === "High" ? "Eco" : "Ultra");
  state.gpuQuality = gpuQuality; this.textContent = gpuQuality; this.classList.toggle("active", gpuQuality !== "Eco"); saveState();
};

var neuralBtn = document.getElementById("neuralBtn");
if (neuralBtn) neuralBtn.onclick = function() {
  neuralActive = !neuralActive; state.neuralActive = neuralActive;
  this.textContent = neuralActive ? "On (Hybrid)" : "Off"; this.classList.toggle("active", neuralActive); saveState();
  if (neuralActive) drawMessage("**Hybrid Neural-Symbolic Engine Active (`v8.50`)**", "bot");
};

var themeBtn = document.getElementById("themeBtn");
if (themeBtn) themeBtn.onclick = function() {
  var d = document.body.classList.toggle("dark-mode"); document.documentElement.classList.toggle("dark-mode", d);
  state.darkMode = d; this.textContent = d ? "Dark" : "Light"; saveState();
};

var pBtn = document.getElementById("personaBtn");
if (pBtn) {
  pBtn.textContent = personas.at(state.personaIdx || 0).label;
  pBtn.onclick = function() { state.personaIdx = ((state.personaIdx || 0) + 1) % personas.length; pBtn.textContent = personas.at(state.personaIdx).label; saveState(); };
}

var tints = new Array({ cls: "", label: "Studio Neutral" }, { cls: "tint-glacier", label: "Glacier Mist" }, { cls: "tint-sand", label: "Warm Sand" });
var gtBtn = document.getElementById("glassThemeBtn");
if (gtBtn) gtBtn.onclick = function() {
  state.tintIdx = (state.tintIdx + 1) % tints.length; document.body.classList.remove("tint-glacier", "tint-sand");
  var cur = tints.at(state.tintIdx); if (cur.cls) document.body.classList.add(cur.cls); this.textContent = cur.label; saveState();
};

var voBtn = document.getElementById("voiceOutBtn");
if (voBtn) voBtn.onclick = function() {
  voiceEnabled = !voiceEnabled; state.voiceEnabled = voiceEnabled;
  this.textContent = voiceEnabled ? "On" : "Off"; this.classList.toggle("active", voiceEnabled); saveState();
};

var xmasBtn = document.getElementById("xmasBtn");
function applyXmas(on) {
  var old = document.getElementById("snowLayer"); if (old) old.remove();
  if (xmasBtn) { xmasBtn.textContent = on ? "On" : "Off"; xmasBtn.classList.toggle("active", on); }
  if (on) {
    var layer = document.createElement("div"); layer.id = "snowLayer"; layer.className = "snow-layer";
    for (var i = 0; i < 24; i++) {
      var fl = document.createElement("div"); fl.className = "snowflake"; fl.textContent = "•";
      fl.style.left = (Math.random() * 100) + "%"; fl.style.fontSize = (7 + Math.random() * 7) + "px";
      fl.style.animationDuration = (6 + Math.random() * 6) + "s"; fl.style.animationDelay = (Math.random() * 5) + "s";
      layer.appendChild(fl);
    }
    document.body.appendChild(layer);
  }
}
if (xmasBtn) xmasBtn.onclick = function() { state.xmas = !state.xmas; saveState(); applyXmas(state.xmas); };

var expBtn = document.getElementById("exportBtn");
if (expBtn) expBtn.onclick = function() {
  var th = getActiveThread();
  var lines = th.msgs.map(function(m) { return m.who.toUpperCase() + ": " + m.text; }).join("\n\n");
  var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(new Array(lines || "Empty"), { type: "text/plain" }));
  a.download = "Liquid-AI-v8.50-Session.txt"; a.click();
};

var fileBtn = document.getElementById("fileBtn");
var fileInput = document.getElementById("fileInput");
if (fileBtn && fileInput) {
  fileBtn.onclick = function(e) { e.preventDefault(); fileInput.click(); };
  fileInput.onchange = function(e) {
    var file = e.target.files && e.target.files.at(0);
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(ev) {
      var text = String(ev.target.result || "");
      var fName = file.name;
      uploadedDoc = { name: fName, content: text };
      var welcome = document.getElementById("welcomeState");
      if (welcome) welcome.style.display = "none";
      var th = getActiveThread();
      th.msgs.push({ who: "user", text: "Attached **" + fName + "**" });
      drawMessage("Attached **" + fName + "**", "user");

      if (fName.toLowerCase().slice(-4) === ".csv") {
        var lines = text.trim().split("\n").slice(0, 8).map(function(l) { return l.split(","); });
        var opts = lines.length > 1 ? { table: { headers: lines.at(0), rows: lines.slice(1) } } : {};
        var msgCsv = "**CSV Table Loaded (`" + fName + "`):**";
        th.msgs.push({ who: "bot", text: msgCsv, opts: opts }); saveState(); drawMessage(msgCsv, "bot", opts);
      } else {
        var summary = "**" + fName + "** indexed with TF-IDF Document Q&A. Ask any question about its contents!\n• Preview: " + cleanSentences(text, 2);
        th.msgs.push({ who: "bot", text: summary }); saveState(); drawMessage(summary, "bot");
      }
    };
    reader.readAsText(file); fileInput.value = "";
  };
}

var micBtn = document.getElementById("micBtn");
var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRec && micBtn) {
  var rec = new SpeechRec(); rec.lang = "en-US";
  micBtn.onclick = function() { micBtn.classList.add("listening"); rec.start(); };
  rec.onresult = function(e) { micBtn.classList.remove("listening"); handleSend(e.results.at(0).at(0).transcript); };
  rec.onerror = function() { micBtn.classList.remove("listening"); };
}

var newThreadBtn = document.getElementById("newThreadBtn");
if (newThreadBtn) newThreadBtn.onclick = function() { var id = "t" + Date.now(); state.threads.unshift({ id: id, title: "Untitled Session", msgs: new Array() }); state.activeId = id; saveState(); loadActiveThread(); };

var sidebarBtn = document.getElementById("sidebarBtn");
if (sidebarBtn) sidebarBtn.onclick = function() { var sb = document.getElementById("chatSidebar"); if (sb) sb.classList.toggle("hidden"); };

var updatesModal = document.getElementById("updatesModal");
var changelogList = document.getElementById("changelogList");
var releases = new Array(
  { ver: "v??.?? • Planned", name: "2027 – 2028", desc: "Full platform architecture overhaul." },
  { ver: "v10.0 • Planned", name: "March 1, 2027", desc: "Major milestone release." },
  { ver: "v9.0b • Planned", name: "February 22, 2027", desc: "Desktop optimizations for macOS, Windows, and Linux." },
  { ver: "v9.0a • Planned", name: "February 1, 2027", desc: "Core performance preparation for v10.0." },
  { ver: "vNY • Next Planned Release", name: "January 1, 2027 — New Year Major Edition", desc: "Multi-document synthesis workspace and expanded neural reasoning." },
  { ver: "v8.50 • Current Release", name: "December 18, 2026 — Tables, Charts, Offline PWA, Share Links & Mini-Apps", desc: "Added interactive comparison tables, CSV table parser, /chart visualizer, sw.js offline PWA app mode, #share URL links, /pomodoro, /clock, /notes, /snake mini-apps, and Ctrl+K Spotlight search." },
  { ver: "v8.21", name: "Per-User Settings & Chat Sync", desc: "All workspace settings and chats automatically save per account." },
  { ver: "v8.2", name: "Maxed-Out Intelligence & Upgraded Profiles", desc: "Added TF-IDF document Q&A, Periodic Table, live Weather/Dictionary/Countries APIs, Function Grapher, and Study Flashcards." },
  { ver: "v8.12", name: "Liquid Glass Revamp & Controls Fix", desc: "Centered welcome card, specular glass orbs, and full Controls toggles." },
  { ver: "v8.11", name: "GPU Ray-Tracing & $0.00 Plan", desc: "Introduced WebGL ray-tracing shader and Founder $0.00 membership modal." },
  { ver: "v8.10", name: "Accounts & Studio Canvas", desc: "Introduced Sign In / Sign Up accounts and atmospheric studio artwork." },
  { ver: "v8.03", name: "Context-Locked Deductive Engine", desc: "Added pronoun context locking and Statistics & Geometry solvers." },
  { ver: "v8.02", name: "Hybrid Neural-Symbolic Engine", desc: "Added Hybrid Neural toggle and timeout-protected API pipeline." },
  { ver: "v8.01", name: "Einstein & Tesla Physics & Live Markets", desc: "Added relativity, Ohm's Law, and Coinbase crypto spot API." },
  { ver: "v8.00c", name: "Dual-Engine Visuals & Photo Lookup", desc: "Introduced procedural canvas art rendering and ESPN team scoreboards." },
  { ver: "v8.00b", name: "Symbolic Calculus, Image & Code Gen", desc: "Added polynomial derivatives, Simpson's rule integrals, and code generation." },
  { ver: "v8.00a", name: "Multi-Source Intelligence Engine", desc: "Upgraded to parallel live sources and fuzzy typo repair." },
  { ver: "v7.99", name: "Studio Liquid Glass Redesign", desc: "Architectural frosted glass UI, Controls popover, and file reader." },
  { ver: "v7.51", name: "Math & Comprehension Engine", desc: "Added linear equation solver and side-by-side comparisons." },
  { ver: "v7.0", name: "Command Menu & Utilities", desc: "Added slash command autocomplete and summarization tools." },
  { ver: "v6.0", name: "Workspace Mini-Apps", desc: "Added focus timer, checklist, flashcards, and surface tint presets." },
  { ver: "v5.0 • Archived", name: "Scrapped Prototype", desc: "Experimental build archived prior to v6.0." },
  { ver: "v4.0", name: "Voice & Graphing", desc: "Added dictation, speech synthesis, graphing canvas, and multi-thread sidebar." },
  { ver: "v3.0", name: "Expanded Knowledge Index", desc: "Connected 500+ live data endpoints and athlete profiles." },
  { ver: "v2.0", name: "Translucent Glass Redesign", desc: "Introduced frosted backdrop blur and dark mode." },
  { ver: "v1.0", name: "Initial Release", desc: "Client-side algebra solver and local memory." }
);

if (changelogList) {
  releases.forEach(function(r) {
    var card = document.createElement("div"); card.className = "rel-card";
    var b = document.createElement("div"); b.className = "rel-badge"; b.textContent = r.ver;
    var h = document.createElement("h3"); h.textContent = r.name;
    var p = document.createElement("p"); p.textContent = r.desc;
    card.appendChild(b); card.appendChild(h); card.appendChild(p);
    changelogList.appendChild(card);
  });
}

var updatesBtn = document.getElementById("updatesBtn");
var closeModalBtn = document.getElementById("closeModalBtn");
if (updatesBtn && updatesModal) updatesBtn.onclick = function() { if (controlsPopover) controlsPopover.classList.remove("open"); updatesModal.classList.add("open"); };
if (closeModalBtn && updatesModal) { closeModalBtn.onclick = function() { updatesModal.classList.remove("open"); }; updatesModal.onclick = function(e) { if (e.target === updatesModal) updatesModal.classList.remove("open"); }; }
var accentBtn = document.getElementById("accentBtn");
if (accentBtn) accentBtn.onclick = function() {
  state.accentIdx = ((state.accentIdx || 0) + 1) % accents.length;
  applyUserPrefs(getUserPrefsSnapshot());
  saveState();
};

var clearAllBtn = document.getElementById("clearAllBtn");
if (clearAllBtn) clearAllBtn.onclick = function() {
  if (!confirm("Clear all sessions in this workspace?")) return;
  state.threads = new Array({ id: "t" + Date.now(), title: "Untitled Session", msgs: new Array() });
  state.activeId = state.threads.at(0).id;
  saveState(); loadActiveThread();
  if (controlsPopover) controlsPopover.classList.remove("open");
};

var charBadge = document.getElementById("charBadge");
if (userInput) {
  userInput.addEventListener("input", function() {
    var len = userInput.value.length;
    if (charBadge) {
      charBadge.style.display = len > 0 ? "inline-block" : "none";
      charBadge.textContent = len + "c";
    }
  });
  userInput.addEventListener("keydown", function(e) {
    if (e.key === "ArrowUp" && promptHistory.length > 0) {
      if (historyCursor < promptHistory.length - 1) historyCursor++;
      userInput.value = promptHistory.at(promptHistory.length - 1 - historyCursor);
      if (charBadge) { charBadge.style.display = "inline-block"; charBadge.textContent = userInput.value.length + "c"; }
      e.preventDefault();
    }
  });
}
if (chatForm) {
  var origSubmit = chatForm.onsubmit;
  chatForm.onsubmit = function(e) {
    var txt = userInput.value.trim();
    if (txt) { promptHistory.push(txt); historyCursor = -1; }
    if (charBadge) charBadge.style.display = "none";
    if (origSubmit) origSubmit.call(this, e);
  };
}

initAuthAndPlans();
applyUserPrefs(getUserPrefsSnapshot());
loadActiveThread();

if (window.location.hash && window.location.hash.indexOf("#share=") === 0) {
  try {
    var sharedText = decodeURIComponent(escape(atob(decodeURIComponent(window.location.hash.slice(7)))));
    var welcome = document.getElementById("welcomeState");
    if (welcome) welcome.style.display = "none";
    drawMessage("**Shared Snapshot:**\n" + sharedText, "bot");
  } catch (e) {}
}
