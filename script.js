var chatStream = document.getElementById("chatStream");
var chatForm = document.getElementById("chatForm");
var userInput = document.getElementById("userInput");
var voiceEnabled = false;
var lastDeepExtract = null;
var uploadedFileCache = null;

var state = {
  userName: null,
  todos: new Array("Review calculus notes", "Test file attachment"),
  pins: new Array(),
  macros: {},
  personaIdx: 0,
  tintIdx: 0,
  xmas: false,
  activeId: "t1",
  threads: new Array({ id: "t1", title: "New Conversation", msgs: new Array() })
};

try {
  var saved = localStorage.getItem("liquid_ai_799");
  if (saved) state = Object.assign(state, JSON.parse(saved));
} catch (e) {}

function saveState() {
  try { localStorage.setItem("liquid_ai_799", JSON.stringify(state)); } catch (e) {}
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

async function getJson(url) {
  try {
    var r = await fetch(url);
    return r.ok ? await r.json() : null;
  } catch (e) {
    return null;
  }
}

var personas = new Array(
  { label: "Standard", prefix: "", suffix: "" },
  { label: "Concise", prefix: "", suffix: "" },
  { label: "Tutor", prefix: "Let's walk through this step by step:\n\n", suffix: "" }
);

function speakText(text) {
  if (!voiceEnabled || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  var clean = text.split("*").join("").split("`").join("");
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(clean.slice(0, 300)));
}

/* Math Engine: Quadratics, Linear Equations, Percentages & Scientific Math */
function solveLocalMath(input) {
  var low = input.toLowerCase().trim();
  var cleanMath = low
    .replace(/(what is x|find x|solve for x|solve|calculate|what is|math:|\?)/gi, "")
    .replace(/×/g, "*").replace(/÷/g, "/").replace(/\^/g, "**").trim();

  var pctMatch = cleanMath.match(/^(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)$/);
  if (pctMatch) {
    var resPct = (parseFloat(pctMatch[1]) / 100) * parseFloat(pctMatch[2]);
    return "**Result:** `" + Number(resPct.toFixed(6)) + "`";
  }

  if (cleanMath.indexOf(" to ") !== -1) {
    var parts = cleanMath.split("convert").join("").split("°").join("").trim().split(" to ");
    if (parts.length === 2) {
      var val = parseFloat(parts.at(0));
      var fU = parts.at(0).replace(/[0-9.-]/g, "").trim();
      var tU = parts.at(1).trim();
      if (!isNaN(val)) {
        if (fU.indexOf("f") === 0 && tU.indexOf("c") === 0) return "**" + val + "°F** = `" + (((val - 32) * 5) / 9).toFixed(2) + "°C`";
        if (fU.indexOf("c") === 0 && tU.indexOf("f") === 0) return "**" + val + "°C** = `" + ((val * 9) / 5 + 32).toFixed(2) + "°F`";
      }
    }
  }

  if (cleanMath.indexOf("=") !== -1 && cleanMath.indexOf("x") !== -1) {
    var eqMatch = cleanMath.match(/[0-9x+\-*/().\s]+=[0-9x+\-*/().\s]+/);
    if (eqMatch) {
      var sides = eqMatch.at(0).trim().split("=");
      if (sides.length === 2) {
        var prep = function(s) {
          return s.replace(/(\d)\s*x/g, "$1*x").replace(/x\s*(\d)/g, "x*$1").replace(/\)\s*x/g, ")*x").replace(/x\s*\(/g, "x*(");
        };
        try {
          var f = Function("x", '"use strict"; return (' + prep(sides.at(0)) + ") - (" + prep(sides.at(1)) + ");");
          var f0 = f(0);
          var f1 = f(1);
          var fNeg1 = f(-1);
          var a = (f1 + fNeg1 - 2 * f0) / 2;
          var b = (f1 - fNeg1) / 2;
          var c = f0;

          if (Math.abs(a) > 1e-10) {
            var disc = b * b - 4 * a * c;
            if (disc < 0) return "**Quadratic Solution (`" + eqMatch.at(0).trim() + "`):** No real roots (discriminant = `" + disc.toFixed(2) + "`).";
            var r1 = Number(((-b + Math.sqrt(disc)) / (2 * a)).toFixed(6));
            var r2 = Number(((-b - Math.sqrt(disc)) / (2 * a)).toFixed(6));
            return "**Quadratic Solution (`" + eqMatch.at(0).trim() + "`):**\n• **Formula:** `x = (-b ± sqrt(b² - 4ac)) / 2a`\n• **Roots:** `x = " + r1 + "` and `x = " + r2 + "`";
          }
          if (Math.abs(b) > 1e-10) {
            return "**Solution (`" + eqMatch.at(0).trim() + "`):** `x = " + Number((-c / b).toFixed(6)) + "`";
          }
        } catch (e) {}
      }
    }
  }

  var mathExpr = cleanMath
    .replace(/(\d)\s*x\s*(\d)/g, "$1*$2")
    .replace(/\bsqrt\(/g, "Math.sqrt(")
    .replace(/\bsin\(/g, "Math.sin(")
    .replace(/\bcos\(/g, "Math.cos(")
    .replace(/\blog\(/g, "Math.log10(")
    .replace(/\bpi\b/g, "Math.PI")
    .trim();

  if (/[0-9]/.test(mathExpr) && /[+\-*/%]|Math\./.test(mathExpr)) {
    try {
      var ans = Function('"use strict"; return (' + mathExpr + ")")();
      if (typeof ans === "number" && isFinite(ans)) return "**Result:** `" + Number(ans.toFixed(6)) + "`";
    } catch (e) {}
  }
  return null;
}

function cleanSentences(rawText, maxSentences) {
  if (!rawText) return "";
  var parts = rawText.replace(/\s+/g, " ").trim().split(". ");
  var picked = parts.slice(0, maxSentences).join(". ");
  if (picked && picked.slice(-1) !== ".") picked += ".";
  return picked;
}

async function getDeepWikiStatement(topic) {
  var api = u(["en","wikipedia","org"],["w","api.php"]) +
    "?action=query&generator=search&gsrsearch=" + encodeURIComponent(topic) +
    "&gsrlimit=1&prop=extracts|pageimages&pithumbsize=400&exintro=true&explaintext=true&format=json&origin=*";
  var data = await getJson(api);
  if (data && data.query && data.query.pages) {
    var keys = Object.keys(data.query.pages);
    if (keys.length > 0) {
      var page = data.query.pages[keys.at(0)];
      if (page && page.extract) {
        lastDeepExtract = page.extract;
        return {
          title: page.title,
          short: cleanSentences(page.extract, 3),
          img: page.thumbnail ? page.thumbnail.source : null
        };
      }
    }
  }
  return null;
}

async function generateIntelligentAnswer(query) {
  var low = query.toLowerCase().trim();

  if ((low === "explain more" || low === "tell me more") && lastDeepExtract) {
    return { text: cleanSentences(lastDeepExtract, 7) };
  }

  if (low.indexOf("compare ") === 0 || low.indexOf("difference between ") === 0) {
    var cleanComp = query.replace(/^(compare|difference between|what is the difference between)\s+/i, "").replace(/[?.!]+$/g, "");
    var items = cleanComp.split(/\s+and\s+|\s+vs\.?\s+/i);
    if (items.length === 2) {
      var pair = await Promise.all(new Array(
        getDeepWikiStatement(items.at(0).trim()),
        getDeepWikiStatement(items.at(1).trim())
      ));
      if (pair.at(0) && pair.at(1)) {
        return {
          text: "**" + pair.at(0).title + " vs. " + pair.at(1).title + "**\n\n" +
            "• **" + pair.at(0).title + ":** " + pair.at(0).short + "\n\n" +
            "• **" + pair.at(1).title + ":** " + pair.at(1).short
        };
      }
    }
  }

  if (low.indexOf("weather") !== -1) {
    var city = low.split("weather in").join("").split("weather").join("").replace(/[?.!]+$/g, "").trim() || "New York";
    var g = await getJson(u(["geocoding-api","open-meteo","com"],["v1","search"]) + "?name=" + encodeURIComponent(city) + "&count=1");
    if (g && g.results && g.results.length) {
      var loc = g.results.at(0);
      var w = await getJson(u(["api","open-meteo","com"],["v1","forecast"]) + "?latitude=" + loc.latitude + "&longitude=" + loc.longitude + "&current_weather=true&temperature_unit=fahrenheit");
      if (w && w.current_weather) return { text: "**" + loc.name + " Weather:** `" + w.current_weather.temperature + "°F` (Wind `" + w.current_weather.windspeed + " mph`)" };
    }
  }

  var wantsImage = low.indexOf("show me") === 0 || low.indexOf("picture of") === 0 || low.indexOf("image of") === 0;
  var subject = query
    .replace(/^(can you |please |show me |picture of |image of |tell me |explain |what is |what are |who is |who was |how does |how do |why is |why do |player )/gi, "")
    .replace(/[?.!]+$/g, "")
    .trim();

  if (!subject) return null;
  var wiki = await getDeepWikiStatement(subject);
  if (wiki) {
    return { text: "**" + wiki.title + "**\n" + wiki.short, img: wantsImage ? wiki.img : null };
  }
  return null;
}function renderGraphWidget(bubble, exprStr) {
  var canvas = document.createElement("canvas");
  canvas.width = 280;
  canvas.height = 165;
  canvas.className = "graph-canvas";
  bubble.appendChild(canvas);

  var ctx = canvas.getContext("2d");
  ctx.strokeStyle = "rgba(156, 163, 175, 0.35)";
  ctx.beginPath();
  ctx.moveTo(0, 82); ctx.lineTo(280, 82);
  ctx.moveTo(140, 0); ctx.lineTo(140, 165);
  ctx.stroke();

  var jsExpr = exprStr.toLowerCase().split("^").join("**");
  ctx.strokeStyle = "#0a84ff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  var started = false;
  for (var px = 0; px <= 280; px += 2) {
    var x = (px - 140) / 18;
    try {
      var y = Function("x", '"use strict"; return (' + jsExpr + ");")(x);
      if (typeof y === "number" && isFinite(y)) {
        var py = 82 - y * 18;
        if (!started) { ctx.moveTo(px, py); started = true; }
        else { ctx.lineTo(px, py); }
      }
    } catch (e) {}
  }
  ctx.stroke();
}

function renderPomodoroWidget(bubble) {
  var box = document.createElement("div");
  box.className = "widget-box";
  var timeDisplay = document.createElement("div");
  timeDisplay.style.fontFamily = "monospace";
  timeDisplay.style.fontSize = "1.15rem";
  timeDisplay.style.fontWeight = "700";
  timeDisplay.textContent = "25:00";

  var row = document.createElement("div");
  row.className = "widget-row";
  var startBtn = document.createElement("button");
  startBtn.type = "button";
  startBtn.className = "mini-btn";
  startBtn.textContent = "Start";
  var resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "mini-btn";
  resetBtn.textContent = "Reset";

  var secs = 1500;
  var timerId = null;

  startBtn.onclick = function() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
      startBtn.textContent = "Resume";
    } else {
      startBtn.textContent = "Pause";
      timerId = setInterval(function() {
        if (secs > 0) {
          secs--;
          var m = Math.floor(secs / 60);
          var s = secs % 60;
          timeDisplay.textContent = (m < 10 ? "0" + m : m) + ":" + (s < 10 ? "0" + s : s);
        } else {
          clearInterval(timerId);
          timeDisplay.textContent = "Done";
        }
      }, 1000);
    }
  };

  resetBtn.onclick = function() {
    clearInterval(timerId);
    timerId = null;
    secs = 1500;
    startBtn.textContent = "Start";
    timeDisplay.textContent = "25:00";
  };

  row.appendChild(startBtn);
  row.appendChild(resetBtn);
  box.appendChild(timeDisplay);
  box.appendChild(row);
  bubble.appendChild(box);
}

function renderWorldClockWidget(bubble) {
  var grid = document.createElement("div");
  grid.className = "clock-grid";
  var zones = new Array(
    { city: "New York", tz: "America/New_York" },
    { city: "London", tz: "Europe/London" },
    { city: "Tokyo", tz: "Asia/Tokyo" },
    { city: "Seoul", tz: "Asia/Seoul" }
  );

  function tickClocks() {
    grid.innerHTML = "";
    zones.forEach(function(z) {
      var cell = document.createElement("div");
      cell.className = "clock-cell";
      var timeStr = new Date().toLocaleTimeString("en-US", {
        timeZone: z.tz,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
      cell.innerHTML = "<strong>" + z.city + "</strong><span>" + timeStr + "</span>";
      grid.appendChild(cell);
    });
  }
  tickClocks();
  setInterval(tickClocks, 1000);
  bubble.appendChild(grid);
}

function renderSnakeWidget(bubble) {
  var wrap = document.createElement("div");
  wrap.className = "widget-box";
  var scoreEl = document.createElement("div");
  scoreEl.style.fontSize = "0.78rem";
  scoreEl.style.fontWeight = "600";
  scoreEl.textContent = "Score: 0 (Arrow Keys)";
  var canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 180;
  canvas.className = "graph-canvas";
  wrap.appendChild(scoreEl);
  wrap.appendChild(canvas);
  bubble.appendChild(wrap);

  var ctx = canvas.getContext("2d");
  var snake = new Array({ x: 6, y: 5 }, { x: 5, y: 5 });
  var dir = { x: 1, y: 0 };
  var food = { x: 12, y: 8 };
  var score = 0;

  function onKey(e) {
    if (e.key === "ArrowUp" && dir.y === 0) dir = { x: 0, y: -1 };
    if (e.key === "ArrowDown" && dir.y === 0) dir = { x: 0, y: 1 };
    if (e.key === "ArrowLeft" && dir.x === 0) dir = { x: -1, y: 0 };
    if (e.key === "ArrowRight" && dir.x === 0) dir = { x: 1, y: 0 };
  }
  document.addEventListener("keydown", onKey);

  var loop = setInterval(function() {
    var head = { x: (snake[0].x + dir.x + 16) % 16, y: (snake[0].y + dir.y + 12) % 12 };
    for (var i = 0; i < snake.length; i++) {
      if (snake[i].x === head.x && snake[i].y === head.y) {
        clearInterval(loop);
        document.removeEventListener("keydown", onKey);
        scoreEl.textContent = "Game Over — Score: " + score;
        return;
      }
    }
    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
      score += 10;
      scoreEl.textContent = "Score: " + score;
      food = { x: Math.floor(Math.random() * 16), y: Math.floor(Math.random() * 12) };
    } else {
      snake.pop();
    }
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, 240, 180);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(food.x * 15, food.y * 15, 14, 14);
    ctx.fillStyle = "#0a84ff";
    snake.forEach(function(s) { ctx.fillRect(s.x * 15, s.y * 15, 14, 14); });
  }, 150);
}

function drawMessage(text, who, wType, wArg, imgUrl) {
  var displayText = text;
  if (who === "bot" && !wType && text.indexOf("Thinking") === -1) {
    var p = personas.at(state.personaIdx || 0);
    if (p && p.prefix && displayText.indexOf(p.prefix) !== 0) displayText = p.prefix + displayText;
  }

  var row = document.createElement("div");
  row.className = "msg " + who;
  var bub = document.createElement("div");
  bub.className = "bubble";

  var safe = displayText.split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;");
  var b = safe.split("**");
  for (var i = 1; i < b.length; i += 2) b[i] = "<strong>" + b[i] + "</strong>";
  var c = b.join("").split("`");
  for (var j = 1; j < c.length; j += 2) c[j] = "<code>" + c[j] + "</code>";
  bub.innerHTML = c.join("");

  if (imgUrl) {
    var img = document.createElement("img");
    img.src = imgUrl;
    img.className = "visual-card-img";
    bub.appendChild(img);
  }
  if (wType === "graph") renderGraphWidget(bub, wArg);
  if (wType === "pomodoro") renderPomodoroWidget(bub);
  if (wType === "clock") renderWorldClockWidget(bub);
  if (wType === "snake") renderSnakeWidget(bub);

  if (who === "bot" && text.indexOf("Thinking") === -1) {
    var bar = document.createElement("div");
    bar.className = "bubble-actions";

    var copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "act-chip";
    copyBtn.textContent = "Copy";
    copyBtn.onclick = function() {
      navigator.clipboard.writeText(text);
      copyBtn.textContent = "Copied";
      setTimeout(function() { copyBtn.textContent = "Copy"; }, 1200);
    };

    var pinBtn = document.createElement("button");
    pinBtn.type = "button";
    pinBtn.className = "act-chip";
    pinBtn.textContent = "Pin";
    pinBtn.onclick = function() {
      state.pins.unshift(text);
      saveState();
      renderPinnedList();
      pinBtn.textContent = "Pinned";
      setTimeout(function() { pinBtn.textContent = "Pin"; }, 1200);
    };

    bar.appendChild(copyBtn);
    bar.appendChild(pinBtn);
    bub.appendChild(bar);
  }

  row.appendChild(bub);
  chatStream.appendChild(row);
  chatStream.scrollTop = chatStream.scrollHeight;
  return bub;
}

function renderPinnedList() {
  var box = document.getElementById("pinnedList");
  box.innerHTML = "";
  if (!state.pins.length) {
    box.innerHTML = "<span style='color:var(--ink-tertiary);font-size:0.74rem;'>No pinned items</span>";
    return;
  }
  state.pins.forEach(function(pText, idx) {
    var card = document.createElement("div");
    card.className = "pin-card";
    var sp = document.createElement("span");
    sp.textContent = pText.replace(/[*`]/g, "");
    sp.onclick = function() { drawMessage(pText, "bot"); };
    var rm = document.createElement("button");
    rm.type = "button";
    rm.className = "thread-del-btn";
    rm.textContent = "×";
    rm.onclick = function(e) { e.stopPropagation(); state.pins.splice(idx, 1); saveState(); renderPinnedList(); };
    card.appendChild(sp);
    card.appendChild(rm);
    box.appendChild(card);
  });
}

function renderSidebar() {
  var list = document.getElementById("threadList");
  list.innerHTML = "";
  state.threads.forEach(function(th) {
    var row = document.createElement("div");
    row.className = "thread-row" + (th.id === state.activeId ? " active" : "");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "thread-title-btn";
    btn.textContent = th.title;
    btn.onclick = function() { state.activeId = th.id; saveState(); loadActiveThread(); };

    var del = document.createElement("button");
    del.type = "button";
    del.className = "thread-del-btn";
    del.textContent = "×";
    del.onclick = function(e) {
      e.stopPropagation();
      state.threads = state.threads.filter(function(t) { return t.id !== th.id; });
      if (!state.threads.length) state.threads.push({ id: "t" + Date.now(), title: "New Conversation", msgs: new Array() });
      if (state.activeId === th.id) state.activeId = state.threads.at(0).id;
      saveState();
      loadActiveThread();
    };

    row.appendChild(btn);
    row.appendChild(del);
    list.appendChild(row);
  });
  renderPinnedList();
}

function loadActiveThread() {
  chatStream.innerHTML = "";
  var th = getActiveThread();
  if (!th.msgs.length) {
    drawMessage("How can I help you today?", "bot");
  } else {
th.msgs.forEach(function(m) { drawMessage(m.text, m.who, m.wType, m.wArg, m.img); });
}
renderSidebar();
}
async function handleSend(rawText) {
var clean = rawText.trim();
if (!clean) return;
var th = getActiveThread();
if (th.title === "New Conversation") th.title = clean.slice(0, 24);
th.msgs.push({ who: "user", text: clean });
drawMessage(clean, "user");
renderSidebar();
var norm = clean.indexOf("/") === 0 ? clean.slice(1) : clean;
var low = norm.toLowerCase();
if (uploadedFileCache && (low === "summarize file" || low === "read full file")) {
var fReply = low === "read full file" ? uploadedFileCache.content.slice(0, 1200) : cleanSentences(uploadedFileCache.content, 4);
th.msgs.push({ who: "bot", text: fReply });
saveState();
drawMessage(fReply, "bot");
return;
}
if (low === "help") {
var hTxt = "Available Commands\n• Solve quadratic or linear equations (x^2 + 5x + 6 = 0)\n• Compare two subjects (compare Mars and Venus)\n• Plot graphs (graph x^2 - 4), clock, pomodoro, or play snake\n• Attach .txt, .csv, .json, or .md files using the paperclip icon";
th.msgs.push({ who: "bot", text: hTxt });
saveState();
drawMessage(hTxt, "bot");
return;
}
if (low.indexOf("graph ") === 0) {
var fn = norm.slice(6).trim();
var gTxt = "y = " + fn + "";
th.msgs.push({ who: "bot", text: gTxt, wType: "graph", wArg: fn });
saveState();
drawMessage(gTxt, "bot", "graph", fn);
return;
}
if (low === "clock") {
th.msgs.push({ who: "bot", text: "World Clock", wType: "clock" });
saveState();
drawMessage("World Clock", "bot", "clock");
return;
}
if (low === "pomodoro") {
th.msgs.push({ who: "bot", text: "Focus Timer", wType: "pomodoro" });
saveState();
drawMessage("Focus Timer", "bot", "pomodoro");
return;
}
if (low.indexOf("play snake") !== -1) {
th.msgs.push({ who: "bot", text: "Snake", wType: "snake" });
saveState();
drawMessage("Snake", "bot", "snake");
return;
}
var thinking = drawMessage("Thinking...", "bot");
var mathAns = solveLocalMath(norm);
if (mathAns) {
th.msgs.push({ who: "bot", text: mathAns });
saveState();
thinking.parentNode.remove();
drawMessage(mathAns, "bot");
speakText(mathAns);
return;
}
var res = await generateIntelligentAnswer(norm);
var outText = res ? res.text : "I couldn't find a direct answer for that. Try rephrasing or attaching a file.";
var outImg = res ? res.img : null;
th.msgs.push({ who: "bot", text: outText, img: outImg });
saveState();
thinking.parentNode.remove();
drawMessage(outText, "bot", null, null, outImg);
speakText(outText);
}
chatForm.onsubmit = function(e) {
e.preventDefault();
var val = userInput.value;
userInput.value = "";
handleSend(val);
};
document.getElementById("quickBar").onclick = function(e) {
if (e.target.tagName === "BUTTON") handleSend(e.target.getAttribute("data-q"));
};
// File Attachment Handler
var fileBtn = document.getElementById("fileBtn");
var fileInput = document.getElementById("fileInput");
fileBtn.onclick = function(e) { e.preventDefault(); fileInput.click(); };
fileInput.onchange = function(e) {
var file = e.target.files && e.target.files[0];
if (!file) return;
var reader = new FileReader();
reader.onload = function(ev) {
var text = String(ev.target.result || "");
uploadedFileCache = { name: file.name, content: text };
var th = getActiveThread();
th.msgs.push({ who: "user", text: "Attached " + file.name + "" });
drawMessage("Attached " + file.name + "", "user");
var summary = "" + file.name + " loaded.\n" + cleanSentences(text, 3);
th.msgs.push({ who: "bot", text: summary });
saveState();
drawMessage(summary, "bot");
};
reader.readAsText(file);
fileInput.value = "";
};
// Holiday Snowfall Toggle
var xmasBtn = document.getElementById("xmasBtn");
function applyXmas(on) {
var old = document.getElementById("snowLayer");
if (old) old.remove();
xmasBtn.classList.toggle("active", on);
if (on) {
var layer = document.createElement("div");
layer.id = "snowLayer";
layer.className = "snow-layer";
for (var i = 0; i < 30; i++) {
var fl = document.createElement("div");
fl.className = "snowflake";
fl.textContent = "•";
fl.style.left = (Math.random() * 100) + "%";
fl.style.fontSize = (8 + Math.random() * 10) + "px";
fl.style.animationDuration = (5 + Math.random() * 6) + "s";
fl.style.animationDelay = (Math.random() * 5) + "s";
layer.appendChild(fl);
}
document.body.appendChild(layer);
}
}
xmasBtn.onclick = function() { state.xmas = !state.xmas; saveState(); applyXmas(state.xmas); };
// Titlebar Controls
var pBtn = document.getElementById("personaBtn");
pBtn.textContent = personas.at(state.personaIdx || 0).label;
pBtn.onclick = function() {
state.personaIdx = ((state.personaIdx || 0) + 1) % personas.length;
pBtn.textContent = personas.at(state.personaIdx).label;
saveState();
};
var tints = new Array(
{ cls: "", label: "Clear Glass" },
{ cls: "tint-sage", label: "Sage Glass" },
{ cls: "tint-rose", label: "Rose Glass" },
{ cls: "tint-frost", label: "Frost Glass" }
);
document.getElementById("glassThemeBtn").onclick = function() {
state.tintIdx = (state.tintIdx + 1) % tints.length;
document.body.classList.remove("tint-sage", "tint-rose", "tint-frost");
var cur = tints.at(state.tintIdx);
if (cur.cls) document.body.classList.add(cur.cls);
this.textContent = cur.label;
saveState();
};
var micBtn = document.getElementById("micBtn");
var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRec) {
var rec = new SpeechRec();
rec.lang = "en-US";
micBtn.onclick = function() { micBtn.classList.add("listening"); rec.start(); };
rec.onresult = function(e) { micBtn.classList.remove("listening"); handleSend(e.results[0][0].transcript); };
rec.onerror = function() { micBtn.classList.remove("listening"); };
}
document.getElementById("voiceOutBtn").onclick = function() {
voiceEnabled = !voiceEnabled;
this.textContent = voiceEnabled ? "Speak: On" : "Speak: Off";
this.classList.toggle("active", voiceEnabled);
};
document.getElementById("exportBtn").onclick = function() {
var th = getActiveThread();
var lines = th.msgs.map(function(m) { return m.who.toUpperCase() + ": " + m.text; }).join("\n\n");
var a = document.createElement("a");
a.href = URL.createObjectURL(new Blob([lines || "Empty"], { type: "text/plain" }));
a.download = "Liquid-AI-Transcript.txt";
a.click();
};
document.getElementById("newThreadBtn").onclick = function() {
var id = "t" + Date.now();
state.threads.unshift({ id: id, title: "New Conversation", msgs: new Array() });
state.activeId = id;
saveState();
loadActiveThread();
};
document.getElementById("sidebarBtn").onclick = function() {
document.getElementById("chatSidebar").classList.toggle("hidden");
};
document.getElementById("themeBtn").onclick = function() {
var dark = document.body.classList.toggle("dark-mode");
document.documentElement.classList.toggle("dark-mode", dark);
this.textContent = dark ? "Light" : "Dark";
};
// Release Notes Sheet
var updatesModal = document.getElementById("updatesModal");
var changelogList = document.getElementById("changelogList");
var releases = new Array(
{ ver: "v??.?? • Planned", name: "2027 – 2028", desc: "Full platform architecture overhaul." },
{ ver: "v10.0 • Planned", name: "March 1, 2027", desc: "Major milestone release." },
{ ver: "v9.0b • Planned", name: "February 22, 2027", desc: "Desktop optimizations for macOS, Windows, and Linux." },
{ ver: "v9.0a • Planned", name: "February 1, 2027", desc: "Core performance preparation for v10.0." },
{ ver: "v8.0 • Planned", name: "January 1, 2027", desc: "New Year major feature release." },
{ ver: "v7.99 • Current", name: "December 18, 2026 (Early Release)", desc: "Refined macOS Liquid Glass interface, file attachment reader, quadratic equation solver, and holiday snowfall toggle." },
{ ver: "v7.51", name: "Math & Comprehension Engine", desc: "Added linear equation solver, scientific functions, and side-by-side topic comparisons." },
{ ver: "v7.0", name: "Command Menu & Utilities", desc: "Added slash command autocomplete, summarization tools, and live trivia." },
{ ver: "v6.0", name: "Workspace Mini-Apps", desc: "Added focus timer, task checklist, flashcards, and glass tint presets." },
{ ver: "v5.0 • Archived", name: "Scrapped Prototype", desc: "Experimental build archived prior to v6.0." },
{ ver: "v4.0", name: "Voice & Graphing", desc: "Added dictation, speech synthesis, interactive graphing canvas, and multi-thread sidebar." },
{ ver: "v3.0", name: "Expanded Knowledge Index", desc: "Connected 500+ live data endpoints and athlete profiles." },
{ ver: "v2.0", name: "Translucent Glass Redesign", desc: "Introduced frosted backdrop blur and dark mode." },
{ ver: "v1.0", name: "Initial Release", desc: "Client-side algebra solver and local memory." }
);
releases.forEach(function(r) {
var card = document.createElement("div");
card.className = "rel-card";
var b = document.createElement("div");
b.className = "rel-badge";
b.textContent = r.ver;
var h = document.createElement("h3");
h.textContent = r.name;
var p = document.createElement("p");
p.textContent = r.desc;
card.appendChild(b);
card.appendChild(h);
card.appendChild(p);
changelogList.appendChild(card);
});
document.getElementById("updatesBtn").onclick = function() { updatesModal.classList.add("open"); };
document.getElementById("closeModalBtn").onclick = function() { updatesModal.classList.remove("open"); };
updatesModal.onclick = function(e) { if (e.target === updatesModal) updatesModal.classList.remove("open"); };
applyXmas(Boolean(state.xmas));
loadActiveThread();
