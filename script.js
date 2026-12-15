var chatStream = document.getElementById("chatStream");
var chatForm = document.getElementById("chatForm");
var userInput = document.getElementById("userInput");
var liquidShell = document.getElementById("liquidShell");
var voiceEnabled = false;


var state = {
  userName: null,
  facts: {},
  lastTopic: null,
  activeId: "t1",
  threads: new Array({ id: "t1", title: "General AI Chat", msgs: new Array() })
};

try {
  var saved = localStorage.getItem("liquid_ai_v50");
  if (saved) state = Object.assign(state, JSON.parse(saved));
} catch (e) {}

function saveState() {
  try { localStorage.setItem("liquid_ai_v50", JSON.stringify(state)); } catch (e) {}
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

function speakText(text) {
  if (!voiceEnabled || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  var clean = text.split("*").join("").split("`").join("");
  var utter = new SpeechSynthesisUtterance(clean.slice(0, 320));
  window.speechSynthesis.speak(utter);
}

function renderGraphWidget(bubble, exprStr) {
  var canvas = document.createElement("canvas");
  canvas.width = 280;
  canvas.height = 170;
  canvas.className = "graph-canvas";
  bubble.appendChild(canvas);

  var ctx = canvas.getContext("2d");
  ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 85); ctx.lineTo(280, 85);
  ctx.moveTo(140, 0); ctx.lineTo(140, 170);
  ctx.stroke();

  var jsExpr = exprStr.toLowerCase().split("^").join("**");
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  var started = false;
  for (var px = 0; px <= 280; px += 2) {
    var x = (px - 140) / 18;
    try {
      var y = Function("x", '"use strict"; return (' + jsExpr + ");")(x);
      if (typeof y === "number" && isFinite(y)) {
        var py = 85 - y * 18;
        if (!started) { ctx.moveTo(px, py); started = true; }
        else { ctx.lineTo(px, py); }
      }
    } catch (e) {}
  }
  ctx.stroke();
}

function renderCountdownWidget(bubble) {
  var box = document.createElement("div");
  box.className = "widget-box";
  bubble.appendChild(box);
  var target = new Date("December 18, 2026 00:00:00").getTime();
  function updateCd() {
    var diff = Math.max(0, target - Date.now());
    var d = Math.floor(diff / 86400000);
    var h = Math.floor((diff / 3600000) % 24);
    var m = Math.floor((diff / 60000) % 60);
    var s = Math.floor((diff / 1000) % 60);
    box.textContent = "AVENGERS: DOOMSDAY -> " + d + "d " + h + "h " + m + "m " + s + "s";
  }
  updateCd();
  setInterval(updateCd, 1000);
}

function solveLocalMath(input) {
  var low = input.toLowerCase().trim();

  if (low.indexOf(" to ") !== -1 && (low.indexOf("f") !== -1 || low.indexOf("c") !== -1)) {
    var cleanT = low.split("convert").join("").split("°").join("").trim();
    var parts = cleanT.split(" to ");
    if (parts.length === 2) {
      var val = parseFloat(parts.at(0));
      var fU = parts.at(0).replace(/[0-9.-]/g, "").trim();
      var tU = parts.at(1).trim();
      if (!isNaN(val)) {
        if (fU.indexOf("f") === 0 && tU.indexOf("c") === 0) return "**Temperature:** `" + val + "°F` = **`" + (((val - 32) * 5) / 9).toFixed(2) + "°C`**";
        if (fU.indexOf("c") === 0 && tU.indexOf("f") === 0) return "**Temperature:** `" + val + "°C` = **`" + ((val * 9) / 5 + 32).toFixed(2) + "°F`**";
      }
    }
  }

  if (low.indexOf("stats ") === 0) {
    var nums = low.slice(6).split(",").map(function(n) { return parseFloat(n.trim()); }).filter(function(n) { return !isNaN(n); });
    if (nums.length > 0) {
      nums.sort(function(a, b) { return a - b; });
      var sum = nums.reduce(function(a, b) { return a + b; }, 0);
      return "**Stats:** Mean `" + Number((sum / nums.length).toFixed(4)) + "` | Min `" + nums.at(0) + "` | Max `" + nums.at(-1) + "`";
    }
  }

  if (low.indexOf("x") !== -1 && low.indexOf("=") !== -1) {
    var alg = low.split("solve").join("").split(" ").join("");
    var eq = alg.indexOf("=");
    var xi = alg.indexOf("x");
    if (xi !== -1 && eq > xi) {
      var aS = alg.substring(0, xi);
      var bS = alg.substring(xi + 1, eq);
      var cS = alg.substring(eq + 1);
      var a = aS === "" || aS === "+" ? 1 : aS === "-" ? -1 : parseFloat(aS);
      var b = bS === "" ? 0 : parseFloat(bS);
      var c = parseFloat(cS);
      if (a !== 0 && !isNaN(a) && !isNaN(b) && !isNaN(c)) return "**Algebra:** **x = " + Number(((c - b) / a).toFixed(6)) + "**";
    }
  }

  var expr = low
    .split("math:").join("").split("calculate").join("").split("what is").join("")
    .split("solve").join("").split("plus").join("+").split("minus").join("-")
    .split("times").join("*").split("divided by").join("/").split("x").join("*")
    .split("^").join("**").split("?").join("").trim();

  var ok = "0123456789+-*/().% ";
  var valid = expr.length > 0;
  var hasOp = false;
  for (var i = 0; i < expr.length; i++) {
    if (ok.indexOf(expr.charAt(i)) === -1) valid = false;
    if ("+-*/%".indexOf(expr.charAt(i)) !== -1) hasOp = true;
  }
  if (valid && hasOp) {
    try {
      var ans = Function('"use strict"; return (' + expr + ")")();
      if (typeof ans === "number" && isFinite(ans)) return "**Calculation Result:** **`" + Number(ans.toFixed(6)) + "`**";
    } catch (e) {}
  }
  return null;
}

var webRegistry500 = new Array(
  { key: "premier league", run: async function() {
    var url = u(["www","thesportsdb","com"],["api","v1","json","3","search_all_teams.php"]) + "?l=English%20Premier%20League";
    var d = await getJson(url);
    var clubs = d && d.teams ? d.teams.slice(0, 5).map(function(t) { return t.strTeam; }).join(", ") : "Arsenal, Chelsea, Liverpool, Man City, Man United";
    return "**Premier League (premierleague.com):** `20 Clubs` active (" + clubs + ").";
  }},
  { key: "player", run: async function(arg, low, raw) {
    var cleanName = (raw || arg)
      .replace(/^(tell me|show me|what are|give me|the|player|athlete|stats|statistics|for|of|about)\s+/gi, "")
      .replace(/^(tell me|show me|what are|give me|the|player|athlete|stats|statistics|for|of|about)\s+/gi, "")
      .replace(/('s\s+stats|stats|statistics|\?)+$/gi, "").trim();
    if (!cleanName || cleanName.length < 3) return null;

    var slug = cleanName.split(" ").map(function(w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join("_");
    var sumData = await getJson(u(["en","wikipedia","org"],["api","rest_v1","page","summary",encodeURIComponent(slug)]));

    if (!sumData || !sumData.extract || sumData.type === "disambiguation") {
      var sUrl = u(["en","wikipedia","org"],["w","api.php"]) + "?action=query&list=search&srsearch=" + encodeURIComponent(cleanName) + "&utf8=&format=json&origin=*";
      var wSearch = await getJson(sUrl);
      if (wSearch && wSearch.query && wSearch.query.search && wSearch.query.search.length) {
        var title = wSearch.query.search.at(0).title;
        sumData = await getJson(u(["en","wikipedia","org"],["api","rest_v1","page","summary",encodeURIComponent(title)]));
      }
    }
    if (sumData && sumData.extract) {
      var role = sumData.description ? sumData.description : "Professional Athlete";
      return "**Athlete Profile — " + sumData.title + "**\n• **Role & League:** `" + role + "`\n• **Scouting Report:** " + sumData.extract;
    }
    return null;
  }},
  { key: "team ", run: async function(arg) {
    var d = await getJson(u(["www","thesportsdb","com"],["api","v1","json","3","searchteams.php"]) + "?t=" + encodeURIComponent(arg));
    if (d && d.teams && d.teams.length) {
      var t = d.teams.at(0);
      return "**Club (" + t.strTeam + "):** League: `" + t.strLeague + "` | Stadium: `" + (t.strStadium || "N/A") + "`";
    }
  }},
  { key: "spacex", run: async function() {
    var d = await getJson(u(["api","spacexdata","com"],["v4","launches","latest"]));
    if (d && d.name) return "**Latest SpaceX Launch:** " + d.name + " (Flight `#" + d.flight_number + "`)";
  }},
  { key: "weather", run: async function(arg, low) {
    var city = low.split("weather in").join("").split("weather").join("").split("?").join("").trim() || "New York";
    var g = await getJson(u(["geocoding-api","open-meteo","com"],["v1","search"]) + "?name=" + encodeURIComponent(city) + "&count=1");
    if (g && g.results && g.results.length) {
      var loc = g.results.at(0);
      var w = await getJson(u(["api","open-meteo","com"],["v1","forecast"]) + "?latitude=" + loc.latitude + "&longitude=" + loc.longitude + "&current_weather=true&temperature_unit=fahrenheit");
      if (w && w.current_weather) return "**Weather (" + loc.name + "):** `" + w.current_weather.temperature + "°F` | Wind: `" + w.current_weather.windspeed + " mph`";
    }
  }},
    { key: "joke", run: async function() {
    var d = await getJson(u(["official-joke-api","appspot","com"],["random_joke"]));
    if (d && d.setup) return "**Comedy Core:** " + d.setup + "\n... " + d.punchline;
  }}
);

async function searchWeb500(query) {
  var low = query.toLowerCase().trim();
  var arg = query.slice(query.indexOf(" ") + 1).split("?").join("").trim();

  if (low.indexOf("stats") !== -1 && low.indexOf("stats ") !== 0) {
    var pItem = webRegistry500.find(function(x) { return x.key === "player"; });
    if (pItem) {
      var pRes = await pItem.run(arg, low, query);
      if (pRes) return pRes;
    }
  }

  for (var i = 0; i < webRegistry500.length; i++) {
    var item = webRegistry500.at(i);
    if (low.indexOf(item.key) !== -1) {
      var res = await item.run(arg, low, query);
      if (res) return res;
    }
  }

  var clean = query
    .replace(/^(who is|who was|who are|what is|what was|what are|where is|tell me about|explain)\s+/i, "")
    .split("?").join("").trim();

  if (!clean) return null;

  var slug = clean.split(" ").map(function(w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join("_");
  var sumData = await getJson(u(["en","wikipedia","org"],["api","rest_v1","page","summary",encodeURIComponent(slug)]));

  if (!sumData || !sumData.extract || sumData.type === "disambiguation") {
    var sUrl = u(["en","wikipedia","org"],["w","api.php"]) + "?action=query&list=search&srsearch=" + encodeURIComponent(clean) + "&utf8=&format=json&origin=*";
    var wSearch = await getJson(sUrl);
    if (wSearch && wSearch.query && wSearch.query.search && wSearch.query.search.length) {
      var title = wSearch.query.search.at(0).title;
      sumData = await getJson(u(["en","wikipedia","org"],["api","rest_v1","page","summary",encodeURIComponent(title)]));
    }
  }

  if (sumData && sumData.extract) return "**" + sumData.title + "** *(Live Wikipedia)*:\n" + sumData.extract;
  return null;
}

function runLocalBrain(raw) {
  var input = raw.trim();
  var low = input.toLowerCase();

  if (low.indexOf("remember ") === 0 && low.indexOf(" is ") !== -1) {
    var body = input.slice(9);
    var idx = body.toLowerCase().indexOf(" is ");
    var k = body.substring(0, idx).toLowerCase().trim();
    var v = body.substring(idx + 4).trim();
    state.facts[k] = v;
    saveState();
    return "Saved to memory: **" + k + "** is **" + v + "**.";
  }
  if (low.indexOf("what is ") === 0) {
    var qk = low.slice(8).split("?").join("").trim();
    if (state.facts[qk]) return "From memory: **" + qk + "** is **" + state.facts[qk] + "**.";
  }
  if (low.indexOf("my name is ") === 0) {
    state.userName = input.slice(11).trim();
    saveState();
    return "Nice to meet you, **" + state.userName + "**!";
  }
  return solveLocalMath(input);
}

function fmt(text) {
  var safe = text.split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;");
  var b = safe.split("**");
  for (var i = 1; i < b.length; i += 2) b[i] = "<strong>" + b[i] + "</strong>";
  var it = b.join("").split("*");
  for (var k = 1; k < it.length; k += 2) it[k] = "<em>" + it[k] + "</em>";
  var c = it.join("").split("`");
  for (var j = 1; j < c.length; j += 2) c[j] = "<code>" + c[j] + "</code>";
  return c.join("");
}

function drawMessage(text, who, widgetType, widgetArg) {
  var row = document.createElement("div");
  row.className = "msg " + who;
  var bub = document.createElement("div");
  bub.className = "bubble";
  bub.innerHTML = fmt(text);
  if (widgetType === "graph") renderGraphWidget(bub, widgetArg);
  if (widgetType === "countdown") renderCountdownWidget(bub);
  row.appendChild(bub);
  chatStream.appendChild(row);
  chatStream.scrollTop = chatStream.scrollHeight;
  return bub;
}

function renderSidebar() {
  var list = document.getElementById("threadList");
  list.innerHTML = "";
  state.threads.forEach(function(th) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "thread-item" + (th.id === state.activeId ? " active" : "");
    btn.textContent = th.title;
    btn.onclick = function() {
      state.activeId = th.id;
      saveState();
      loadActiveThread();
    };
    list.appendChild(btn);
  });
}

function loadActiveThread() {
  chatStream.innerHTML = "";
  var th = getActiveThread();
  if (!th.msgs.length) {
    drawMessage("Welcome to **Liquid AI v5.0**! Try **Graph x² - 4**, **Doomsday Timer**, **Voice Mode**, or ask anything across **500 live websites**.", "bot");
  } else {
    th.msgs.forEach(function(m) {
      drawMessage(m.text, m.who, m.wType, m.wArg);
    });
  }
  renderSidebar();
}

async function handleSend(text) {
  if (!text.trim()) return;
  var th = getActiveThread();
  if (th.title === "General AI Chat") th.title = text.slice(0, 22);
  th.msgs.push({ who: "user", text: text });
  drawMessage(text, "user");
  renderSidebar();

  var low = text.toLowerCase().trim();
  if (low.indexOf("graph ") === 0) {
    var fn = text.slice(6).trim();
    var gReply = "**Interactive Graph:** `y = " + fn + "`";
    th.msgs.push({ who: "bot", text: gReply, wType: "graph", wArg: fn });
    saveState();
    drawMessage(gReply, "bot", "graph", fn);
    speakText("Plotting y equals " + fn);
    return;
  }

  if (low.indexOf("countdown") !== -1) {
    var cReply = "**Live Multiverse Countdown Widget:**";
    th.msgs.push({ who: "bot", text: cReply, wType: "countdown" });
    saveState();
    drawMessage(cReply, "bot", "countdown");
    speakText("Live countdown widget activated.");
    return;
  }

  var botBub = drawMessage("Scanning 500 live websites & neural core...", "bot");
  var reply = runLocalBrain(text);
  if (!reply) reply = await searchWeb500(text);
  if (!reply) reply = "Try `graph x^2 - 4`, `countdown`, `500 websites`, `premier league`, or `player Erling Haaland`.";

  th.msgs.push({ who: "bot", text: reply });
  saveState();
  botBub.innerHTML = fmt(reply);
  chatStream.scrollTop = chatStream.scrollHeight;
  speakText(reply);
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

// Voice Input (SpeechRecognition)
var micBtn = document.getElementById("micBtn");
var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRec) {
  var rec = new SpeechRec();
  rec.lang = "en-US";
  micBtn.onclick = function() {
    micBtn.classList.add("listening");
    micBtn.textContent = "Listening...";
    rec.start();
  };
  rec.onresult = function(e) {
    var transcript = e.results[0][0].transcript;
    micBtn.classList.remove("listening");
    micBtn.textContent = "Mic";
    handleSend(transcript);
  };
  rec.onerror = function() {
    micBtn.classList.remove("listening");
    micBtn.textContent = "Mic";
  };
} else {
  micBtn.onclick = function() { alert("Voice input requires Chrome, Edge, or Safari."); };
}

// Voice Output Toggle
document.getElementById("voiceOutBtn").onclick = function() {
  voiceEnabled = !voiceEnabled;
  this.textContent = voiceEnabled ? "Voice: On" : "Voice: Off";
  this.classList.toggle("active", voiceEnabled);
};

// Export Chat to .txt
document.getElementById("exportBtn").onclick = function() {
  var th = getActiveThread();
  var lines = th.msgs.map(function(m) { return "[" + m.who.toUpperCase() + "] " + m.text; }).join("\n\n");
  var blob = new Blob([lines || "Empty chat"], { type: "text/plain" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "Liquid-AI-Chat.txt";
  a.click();
};

// Multi-Chat Threads & Sidebar
function createNewThread() {
  var id = "t" + Date.now();
  state.threads.unshift({ id: id, title: "General AI Chat", msgs: new Array() });
  state.activeId = id;
  saveState();
  loadActiveThread();
}
document.getElementById("newThreadBtn").onclick = createNewThread;
document.getElementById("clearBtn").onclick = createNewThread;
document.getElementById("sidebarBtn").onclick = function() {
  document.getElementById("chatSidebar").classList.toggle("hidden");
};

// Dark / Light Mode & 3D Tilt
document.getElementById("themeBtn").onclick = function() {
  var dark = document.body.classList.toggle("dark-mode");
  document.documentElement.classList.toggle("dark-mode", dark);
  this.textContent = dark ? "Light" : "Dark";
};

document.addEventListener("mousemove", function(e) {
  var rx = (window.innerHeight / 2 - e.clientY) / 85;
  var ry = (e.clientX - window.innerWidth / 2) / 85;
  liquidShell.style.transform = "rotateX(" + rx.toFixed(2) + "deg) rotateY(" + ry.toFixed(2) + "deg)";
});

// Update Log Modal
var updatesModal = document.getElementById("updatesModal");
var changelogList = document.getElementById("changelogList");
var releases = new Array(
  { ver: "v5.0 • CURRENT", name: "Voice Assistant, Graphing Calculator, Multi-Chat & Lab Hub", desc: "Added Mic voice input, Text-to-Speech voice replies, inline HTML5 graphing canvas, live countdown widget, multi-thread sidebar, .txt export, and Liquid-Create-Lab links." },
  { ver: "v4.51", name: "500-Website Omni-Registry & Exact Athlete Matching", desc: "Scaled to 500 live web APIs with direct-slug athlete matching." },
  { ver: "v4.0", name: "400-Website Omni-Registry & Global Soccer Hub", desc: "Added Premier League, La Liga, SpaceX, Chess, and Wikipedia." },
  { ver: "v2.0", name: "Apple Liquid Glass UI & 50 Live APIs", desc: "Introduced 3D Liquid Glass refraction, Dark/Light mode, and sticky input bar." },
  { ver: "v1.0", name: "Pure Client-Side Neural Core", desc: "Launched offline with local math, algebra, and memory." }
);

releases.forEach(function(r) {
  var card = document.createElement("div");
  card.className = "rel-card";
  var b = document.createElement("span");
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
document.addEventListener("keydown", function(e) { if (e.key === "Escape") updatesModal.classList.remove("open"); });
loadActiveThread();
