var chatStream = document.getElementById("chatStream");
var chatForm = document.getElementById("chatForm");
var userInput = document.getElementById("userInput");
var liquidShell = document.getElementById("liquidShell");
var voiceEnabled = false;
var audioCtx = null;
var activeAudioNode = null;

var state = {
  userName: null,
  facts: {},
  todos: new Array("Explore Liquid AI v7.0", "Test Slash Commands (/)"),
  tintIdx: 0,
  activeId: "t1",
  threads: new Array({ id: "t1", title: "General AI Chat", msgs: new Array() })
};

try {
  var saved = localStorage.getItem("liquid_ai_v70");
  if (saved) state = Object.assign(state, JSON.parse(saved));
} catch (e) {}

function saveState() {
  try { localStorage.setItem("liquid_ai_v70", JSON.stringify(state)); } catch (e) {}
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
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(clean.slice(0, 300)));
}

function renderGraphWidget(bubble, exprStr) {
  var canvas = document.createElement("canvas");
  canvas.width = 280;
  canvas.height = 165;
  canvas.className = "graph-canvas";
  bubble.appendChild(canvas);

  var ctx = canvas.getContext("2d");
  ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  ctx.beginPath();
  ctx.moveTo(0, 82); ctx.lineTo(280, 82);
  ctx.moveTo(140, 0); ctx.lineTo(140, 165);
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
  timeDisplay.style.fontSize = "1.2rem";
  timeDisplay.style.fontWeight = "800";
  timeDisplay.textContent = "25:00 — Focus Session";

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

  function drawTime() {
    var m = Math.floor(secs / 60);
    var s = secs % 60;
    timeDisplay.textContent = (m < 10 ? "0" + m : m) + ":" + (s < 10 ? "0" + s : s) + " — Focus Timer";
  }

  startBtn.onclick = function() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
      startBtn.textContent = "Resume";
    } else {
      startBtn.textContent = "Pause";
      timerId = setInterval(function() {
        if (secs > 0) { secs--; drawTime(); }
        else { clearInterval(timerId); timeDisplay.textContent = "Session Complete!"; }
      }, 1000);
    }
  };

  resetBtn.onclick = function() {
    clearInterval(timerId);
    timerId = null;
    secs = 1500;
    startBtn.textContent = "Start";
    drawTime();
  };

  row.appendChild(startBtn);
  row.appendChild(resetBtn);
  box.appendChild(timeDisplay);
  box.appendChild(row);
  bubble.appendChild(box);
}
function renderTodoWidget(bubble) {
  var box = document.createElement("div");
  box.className = "widget-box";
  var listDiv = document.createElement("div");

  function redrawTodos() {
    listDiv.innerHTML = "";
    state.todos.forEach(function(item, idx) {
      var row = document.createElement("div");
      row.className = "todo-item";
      var span = document.createElement("span");
      span.textContent = "• " + item;
      var del = document.createElement("button");
      del.type = "button";
      del.className = "mini-btn";
      del.textContent = "Done";
      del.onclick = function() {
        state.todos.splice(idx, 1);
        saveState();
        redrawTodos();
      };
      row.appendChild(span);
      row.appendChild(del);
      listDiv.appendChild(row);
    });
  }

  var addRow = document.createElement("div");
  addRow.className = "widget-row";
  var inp = document.createElement("input");
  inp.className = "widget-input";
  inp.placeholder = "New task...";
  var addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "mini-btn";
  addBtn.textContent = "Add";
  addBtn.onclick = function() {
    if (inp.value.trim()) {
      state.todos.push(inp.value.trim());
      inp.value = "";
      saveState();
      redrawTodos();
    }
  };

  addRow.appendChild(inp);
  addRow.appendChild(addBtn);
  box.appendChild(listDiv);
  box.appendChild(addRow);
  bubble.appendChild(box);
  redrawTodos();
}

function renderFlashcardsWidget(bubble, rawCards) {
  var pairs = rawCards.split("|").map(function(p) {
    var parts = p.split("=");
    return { q: (parts.at(0) || "Term").trim(), a: (parts.at(1) || "Definition").trim() };
  });
  var idx = 0;
  var flipped = false;

  var cardBox = document.createElement("div");
  cardBox.className = "flashcard-box";
  var navRow = document.createElement("div");
  navRow.className = "widget-row";
  var nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "mini-btn";
  nextBtn.textContent = "Next Card (" + pairs.length + " total)";

  function updateCard() {
    var cur = pairs.at(idx);
    cardBox.textContent = flipped
      ? "Answer: " + cur.a
      : "Question (" + (idx + 1) + "/" + pairs.length + "): " + cur.q + " (Click to flip)";
  }

  cardBox.onclick = function() { flipped = !flipped; updateCard(); };
  nextBtn.onclick = function() { idx = (idx + 1) % pairs.length; flipped = false; updateCard(); };

  navRow.appendChild(nextBtn);
  bubble.appendChild(cardBox);
  bubble.appendChild(navRow);
  updateCard();
}

function toggleFocusSound(mode, statusEl) {
  if (activeAudioNode) {
    try { activeAudioNode.stop(); } catch (e) {}
    activeAudioNode = null;
    if (statusEl) statusEl.textContent = "Audio Stopped";
    return;
  }
  var AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  if (!audioCtx) audioCtx = new AudioContext();

  if (mode === "rain") {
    var bufferSize = audioCtx.sampleRate * 2;
    var buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    var lastOut = 0;
    for (var i = 0; i < bufferSize; i++) {
      var white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.5;
    }
    var noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    var gain = audioCtx.createGain();
    gain.gain.value = 0.18;
    noise.connect(gain);
    gain.connect(audioCtx.destination);
    noise.start();
    activeAudioNode = noise;
    if (statusEl) statusEl.textContent = "Playing: Deep Rain / Brown Noise";
  } else {
    var osc = audioCtx.createOscillator();
    var g2 = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = 174;
    g2.gain.value = 0.08;
    osc.connect(g2);
    g2.connect(audioCtx.destination);
    osc.start();
    activeAudioNode = osc;
    if (statusEl) statusEl.textContent = "Playing: 174Hz Deep Focus Tone";
  }
}

function renderAudioWidget(bubble) {
  var box = document.createElement("div");
  box.className = "widget-box";
  var status = document.createElement("div");
  status.style.fontWeight = "800";
  status.style.fontSize = "0.82rem";
  status.textContent = "Web Audio Focus Deck Ready";

  var row = document.createElement("div");
  row.className = "widget-row";
  var rainBtn = document.createElement("button");
  rainBtn.type = "button";
  rainBtn.className = "mini-btn";
  rainBtn.textContent = "Rain Noise";
  rainBtn.onclick = function() { toggleFocusSound("rain", status); };

  var toneBtn = document.createElement("button");
  toneBtn.type = "button";
  toneBtn.className = "mini-btn";
  toneBtn.textContent = "174Hz Focus";
  toneBtn.onclick = function() { toggleFocusSound("tone", status); };

  row.appendChild(rainBtn);
  row.appendChild(toneBtn);
  box.appendChild(status);
  box.appendChild(row);
  bubble.appendChild(box);
}

async function renderTriviaWidget(bubble) {
  var box = document.createElement("div");
  box.className = "widget-box";
  box.textContent = "Loading live trivia question...";
  bubble.appendChild(box);

  var d = await getJson(u(["opentdb","com"],["api.php"]) + "?amount=1&type=multiple");
  if (!d || !d.results || !d.results.length) {
    box.textContent = "Trivia server busy — try again in a second!";
    return;
  }
  var qObj = d.results.at(0);
  var parser = document.createElement("div");
  parser.innerHTML = qObj.question;
  var cleanQ = parser.textContent;
  parser.innerHTML = qObj.correct_answer;
  var correct = parser.textContent;

  var opts = qObj.incorrect_answers.map(function(ans) {
    parser.innerHTML = ans;
    return parser.textContent;
  });
  opts.push(correct);
  opts.sort(function() { return Math.random() - 0.5; });

  box.innerHTML = "";
  var qTitle = document.createElement("div");
  qTitle.style.fontWeight = "800";
  qTitle.style.marginBottom = "6px";
  qTitle.textContent = cleanQ;
  box.appendChild(qTitle);

  opts.forEach(function(opt) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "quiz-opt-btn";
    b.textContent = opt;
    b.onclick = function() {
      if (opt === correct) {
        b.classList.add("correct");
        b.textContent = opt + "  ✓ Correct!";
      } else {
        b.classList.add("wrong");
        b.textContent = opt + "  ✗ (Answer: " + correct + ")";
      }
    };
    box.appendChild(b);
  });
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
        if (fU.indexOf("f") === 0 && tU.indexOf("c") === 0) {
          return "**Temperature:** `" + val + "°F` = **`" + (((val - 32) * 5) / 9).toFixed(2) + "°C`**";
        }
        if (fU.indexOf("c") === 0 && tU.indexOf("f") === 0) {
          return "**Temperature:** `" + val + "°C` = **`" + ((val * 9) / 5 + 32).toFixed(2) + "°F`**";
        }
      }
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
      if (a !== 0 && !isNaN(a) && !isNaN(b) && !isNaN(c)) {
        return "**Algebra:** **x = " + Number(((c - b) / a).toFixed(6)) + "**";
      }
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
      if (typeof ans === "number" && isFinite(ans)) {
        return "**Calculation Result:** **`" + Number(ans.toFixed(6)) + "`**";
      }
    } catch (e) {}
  }
  return null;
}

async function fetchWikiWithImage(topic) {
  var slug = topic.split(" ").map(function(w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join("_");
  var sumData = await getJson(u(["en","wikipedia","org"],["api","rest_v1","page","summary",encodeURIComponent(slug)]));

  if (!sumData || !sumData.extract || sumData.type === "disambiguation") {
    var sUrl = u(["en","wikipedia","org"],["w","api.php"]) + "?action=query&list=search&srsearch=" + encodeURIComponent(topic) + "&utf8=&format=json&origin=*";
    var wSearch = await getJson(sUrl);
    if (wSearch && wSearch.query && wSearch.query.search && wSearch.query.search.length) {
      var title = wSearch.query.search.at(0).title;
      sumData = await getJson(u(["en","wikipedia","org"],["api","rest_v1","page","summary",encodeURIComponent(title)]));
    }
  }
  return sumData;
}

async function searchWeb500(query) {
  var low = query.toLowerCase().trim();

  if (low.indexOf("premier league") !== -1) {
    var d = await getJson(u(["www","thesportsdb","com"],["api","v1","json","3","search_all_teams.php"]) + "?l=English%20Premier%20League");
    var clubs = d && d.teams ? d.teams.slice(0, 5).map(function(t) { return t.strTeam; }).join(", ") : "Arsenal, Chelsea, Liverpool, Man City, Man United";
    return { text: "**Premier League (premierleague.com):** `20 Clubs` active (" + clubs + ")." };
  }

  if (low.indexOf("weather") !== -1) {
    var city = low.split("weather in").join("").split("weather").join("").split("?").join("").trim() || "New York";
    var g = await getJson(u(["geocoding-api","open-meteo","com"],["v1","search"]) + "?name=" + encodeURIComponent(city) + "&count=1");
    if (g && g.results && g.results.length) {
      var loc = g.results.at(0);
      var w = await getJson(u(["api","open-meteo","com"],["v1","forecast"]) + "?latitude=" + loc.latitude + "&longitude=" + loc.longitude + "&current_weather=true&temperature_unit=fahrenheit");
      if (w && w.current_weather) {
        return { text: "**Weather (" + loc.name + "):** `" + w.current_weather.temperature + "°F` | Wind: `" + w.current_weather.windspeed + " mph`" };
      }
    }
  }

  if (low.indexOf("joke") !== -1) {
    var j = await getJson(u(["official-joke-api","appspot","com"],["random_joke"]));
    if (j && j.setup) return { text: "**Comedy Core:** " + j.setup + "\n... " + j.punchline };
  }

  if (low.indexOf("500 websites") !== -1 || low.indexOf("500 sites") !== -1) {
    return { text: "**Liquid AI v7.0 — 500-Website Omni-Registry + AI OS:**\n• **Slash Commands (`/`):** `/summarize`, `/quiz`, `/focus sounds`, `/play trivia`, `/roll d20`, `/flip a coin`\n• **Mini-Apps:** `pomodoro`, `todo`, `flashcards: Q = A | Q2 = A2`, `graph x^2 - 4`, `run js: 2+2`\n• **Visual Cards:** `show me Erling Haaland` or `show me Tokyo`\n• **Soccer & Global Intel:** `premier league`, `player Erling Haaland`, Weather, Crypto, Wikipedia" };
  }

  var clean = query
    .replace(/^(show me|picture of|image of|who is|who was|what is|what are|tell me about|explain|player)\s+/gi, "")
    .split("?").join("").trim();

  if (!clean) return null;
  var sumData = await fetchWikiWithImage(clean);
  if (sumData && sumData.extract) {
    var imgUrl = sumData.thumbnail ? sumData.thumbnail.source : null;
    var role = sumData.description ? "`" + sumData.description + "`\n" : "";
    return { text: "**" + sumData.title + "**\n" + role + sumData.extract, img: imgUrl };
  }
  return null;
}
function drawMessage(text, who, wType, wArg, imgUrl) {
  var row = document.createElement("div");
  row.className = "msg " + who;
  var bub = document.createElement("div");
  bub.className = "bubble";

  var safe = text.split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;");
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
  if (wType === "todo") renderTodoWidget(bub);
  if (wType === "flashcards") renderFlashcardsWidget(bub, wArg);
  if (wType === "audio") renderAudioWidget(bub);
  if (wType === "trivia") renderTriviaWidget(bub);
  if (wType === "dice") {
    var badge = document.createElement("div");
    badge.className = "dice-badge";
    badge.textContent = wArg;
    bub.appendChild(badge);
  }

  row.appendChild(bub);
  chatStream.appendChild(row);
  chatStream.scrollTop = chatStream.scrollHeight;
  return bub;
}

function deleteThread(id) {
  state.threads = state.threads.filter(function(t) { return t.id !== id; });
  if (state.threads.length === 0) {
    state.threads.push({ id: "t" + Date.now(), title: "General AI Chat", msgs: new Array() });
  }
  if (state.activeId === id) state.activeId = state.threads.at(0).id;
  saveState();
  loadActiveThread();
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
    btn.onclick = function() {
      state.activeId = th.id;
      saveState();
      loadActiveThread();
    };

    var delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "thread-del-btn";
    delBtn.textContent = "×";
    delBtn.onclick = function(e) {
      e.stopPropagation();
      deleteThread(th.id);
    };

    row.appendChild(btn);
    row.appendChild(delBtn);
    list.appendChild(row);
  });
}

function loadActiveThread() {
  chatStream.innerHTML = "";
  var th = getActiveThread();
  if (!th.msgs.length) {
    drawMessage("Welcome to **Liquid AI v7.0**! Type **`/`** for commands, or click **Play Trivia**, **Focus Audio**, **Pomodoro**, **Flashcards**, or **Image Card**.", "bot");
  } else {
    th.msgs.forEach(function(m) {
      drawMessage(m.text, m.who, m.wType, m.wArg, m.img);
    });
  }
  renderSidebar();
}

async function handleSend(rawText) {
  var cleanInput = rawText.trim();
  if (!cleanInput) return;

  var th = getActiveThread();
  if (th.title === "General AI Chat") th.title = cleanInput.slice(0, 22);
  th.msgs.push({ who: "user", text: cleanInput });
  drawMessage(cleanInput, "user");
  renderSidebar();

  var norm = cleanInput.indexOf("/") === 0 ? cleanInput.slice(1) : cleanInput;
  var low = norm.toLowerCase();

  if (low === "help" || low === "commands") {
    var hTxt = "**Liquid AI v7.0 Slash Commands & Shortcuts:**\n• `/summarize [paste notes]` — Extracts 3 key bullet points & reading time\n• `/quiz [paste notes]` — Generates a quick study check\n• `/focus sounds` — Web Audio Rain & 174Hz Focus synthesizer\n• `/play trivia` | `/roll d20` | `/flip a coin`\n• **Shortcuts:** `Ctrl/Cmd + K` (New Chat) | `Ctrl/Cmd + /` (Toggle Sidebar)";
    th.msgs.push({ who: "bot", text: hTxt });
    saveState();
    drawMessage(hTxt, "bot");
    return;
  }

  if (low.indexOf("summarize ") === 0 || low.indexOf("summarize:") === 0) {
    var body = norm.slice(10).trim();
    var sents = body.split(".").map(function(s) { return s.trim(); }).filter(Boolean);
    var words = body.split(" ").filter(Boolean).length;
    var bullets = sents.slice(0, 3).map(function(s) { return "• " + s + "."; }).join("\n");
    var sumReply = "**Smart Summary (" + words + " words • ~" + Math.max(1, Math.ceil(words / 200)) + " min read):**\n" + (bullets || "• " + body);
    th.msgs.push({ who: "bot", text: sumReply });
    saveState();
    drawMessage(sumReply, "bot");
    return;
  }

  if (low.indexOf("quiz ") === 0 || low.indexOf("quiz:") === 0) {
    var topicTxt = norm.slice(5).trim();
    var qReply = "**Study Check:** Based on *" + topicTxt.slice(0, 60) + "...*, explain the main cause and outcome in your own words!";
    th.msgs.push({ who: "bot", text: qReply });
    saveState();
    drawMessage(qReply, "bot");
    return;
  }

  if (low.indexOf("focus sound") !== -1) {
    var aTxt = "**Ambient Focus Soundscape:**";
    th.msgs.push({ who: "bot", text: aTxt, wType: "audio" });
    saveState();
    drawMessage(aTxt, "bot", "audio");
    return;
  }

  if (low.indexOf("play trivia") !== -1) {
    var trTxt = "**Live Trivia Arena:**";
    th.msgs.push({ who: "bot", text: trTxt, wType: "trivia" });
    saveState();
    drawMessage(trTxt, "bot", "trivia");
    return;
  }

  if (low.indexOf("roll d20") !== -1 || low.indexOf("flip a coin") !== -1) {
    var isCoin = low.indexOf("coin") !== -1;
    var resVal = isCoin ? (Math.random() < 0.5 ? "HEADS" : "TAILS") : ("D20 ROLL: " + (Math.floor(Math.random() * 20) + 1));
    var dTxt = isCoin ? "**3D Coin Flip:**" : "**20-Sided Die Roll:**";
    th.msgs.push({ who: "bot", text: dTxt, wType: "dice", wArg: resVal });
    saveState();
    drawMessage(dTxt, "bot", "dice", resVal);
    return;
  }

  if (low.indexOf("graph ") === 0) {
    var fn = norm.slice(6).trim();
    var gText = "**Interactive Graph:** `y = " + fn + "`";
    th.msgs.push({ who: "bot", text: gText, wType: "graph", wArg: fn });
    saveState();
    drawMessage(gText, "bot", "graph", fn);
    return;
  }

  if (low.indexOf("pomodoro") !== -1) {
    var pText = "**Pomodoro Focus Timer:**";
    th.msgs.push({ who: "bot", text: pText, wType: "pomodoro" });
    saveState();
    drawMessage(pText, "bot", "pomodoro");
    return;
  }

  if (low.indexOf("todo") !== -1 || low.indexOf("to-do") !== -1) {
    var tText = "**Persistent Task Manager:**";
    th.msgs.push({ who: "bot", text: tText, wType: "todo" });
    saveState();
    drawMessage(tText, "bot", "todo");
    return;
  }

  if (low.indexOf("flashcards:") === 0) {
    var cardsRaw = norm.slice(11).trim();
    var fText = "**Study Flashcards Deck:**";
    th.msgs.push({ who: "bot", text: fText, wType: "flashcards", wArg: cardsRaw });
    saveState();
    drawMessage(fText, "bot", "flashcards", cardsRaw);
    return;
  }

  if (low.indexOf("run js:") === 0) {
    var codeStr = norm.slice(7).trim();
    var out = "";
    try { out = String(Function('"use strict"; return (' + codeStr + ")")()); }
    catch (err) { out = "Error: " + err.message; }
    var jsReply = "**JS Sandbox Output:** `" + out + "`";
    th.msgs.push({ who: "bot", text: jsReply });
    saveState();
    drawMessage(jsReply, "bot");
    return;
  }

  var botBub = drawMessage("Scanning 500 live websites & neural core...", "bot");
  var mathAns = solveLocalMath(norm);
  if (mathAns) {
    th.msgs.push({ who: "bot", text: mathAns });
    saveState();
    botBub.parentNode.remove();
    drawMessage(mathAns, "bot");
    speakText(mathAns);
    return;
  }

  var webRes = await searchWeb500(norm);
  var finalText = webRes ? webRes.text : "Type `/` for commands, or try `show me Erling Haaland`, `play trivia`, `focus sounds`, or `graph x^2 - 4`.";
  var finalImg = webRes ? webRes.img : null;

  th.msgs.push({ who: "bot", text: finalText, img: finalImg });
  saveState();
  botBub.parentNode.remove();
  drawMessage(finalText, "bot", null, null, finalImg);
  speakText(finalText);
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

// Slash Command Menu & Shortcuts
(function initSlashUI() {
  var cmds = new Array(
    { cmd: "/summarize ", desc: "Summarize pasted notes" },
    { cmd: "/quiz ", desc: "Create study check from notes" },
    { cmd: "/focus sounds", desc: "Play rain or 174Hz audio" },
    { cmd: "/play trivia", desc: "Play live trivia game" },
    { cmd: "/roll d20", desc: "Roll 20-sided die" },
    { cmd: "/flip a coin", desc: "Flip a 3D coin" },
    { cmd: "/graph x^2 - 4", desc: "Plot live math graph" },
    { cmd: "/pomodoro", desc: "Launch 25-min timer" },
    { cmd: "/todo", desc: "Open task checklist" }
  );
  var chatMain = document.querySelector(".chat-main");
  if (!chatMain) return;
  chatMain.style.position = "relative";
  var menu = document.createElement("div");
  menu.className = "slash-menu";
  chatMain.appendChild(menu);

  userInput.addEventListener("input", function() {
    var v = userInput.value.trim().toLowerCase();
    if (v.indexOf("/") === 0 && v.indexOf(" ") === -1) {
      menu.innerHTML = "";
      var matches = cmds.filter(function(c) { return c.cmd.indexOf(v) === 0 || v === "/"; });
      matches.forEach(function(c) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "slash-item";
        b.innerHTML = "<strong>" + c.cmd + "</strong><span>" + c.desc + "</span>";
        b.onclick = function() { userInput.value = c.cmd; menu.classList.remove("open"); userInput.focus(); };
        menu.appendChild(b);
      });
      menu.classList.toggle("open", matches.length > 0);
    } else {
      menu.classList.remove("open");
}
});
document.addEventListener("keydown", function(e) {
if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); createNewThread(); }
if ((e.ctrlKey || e.metaKey) && e.key === "/") { e.preventDefault(); document.getElementById("chatSidebar").classList.toggle("hidden"); }
});
})();
// Glass Tints, Voice, Export, Threads, Dark Mode & Update Log
var tints = new Array(
{ cls: "", label: "Tint: Sapphire" },
{ cls: "tint-emerald", label: "Tint: Emerald" },
{ cls: "tint-crimson", label: "Tint: Crimson" },
{ cls: "tint-gold", label: "Tint: Gold" }
);
document.getElementById("glassThemeBtn").onclick = function() {
state.tintIdx = (state.tintIdx + 1) % tints.length;
document.body.classList.remove("tint-emerald", "tint-crimson", "tint-gold");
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
micBtn.onclick = function() { micBtn.classList.add("listening"); micBtn.textContent = "Listening..."; rec.start(); };
rec.onresult = function(e) { micBtn.classList.remove("listening"); micBtn.textContent = "Mic"; handleSend(e.results[0][0].transcript); };
rec.onerror = function() { micBtn.classList.remove("listening"); micBtn.textContent = "Mic"; };
}
document.getElementById("voiceOutBtn").onclick = function() {
voiceEnabled = !voiceEnabled;
this.textContent = voiceEnabled ? "Voice: On" : "Voice: Off";
this.classList.toggle("active", voiceEnabled);
};
document.getElementById("exportBtn").onclick = function() {
var th = getActiveThread();
var lines = th.msgs.map(function(m) { return "[" + m.who.toUpperCase() + "] " + m.text; }).join("\n\n");
var a = document.createElement("a");
a.href = URL.createObjectURL(new Blob([lines || "Empty chat"], { type: "text/plain" }));
a.download = "Liquid-AI-v7.txt";
a.click();
};
function createNewThread() {
var id = "t" + Date.now();
state.threads.unshift({ id: id, title: "General AI Chat", msgs: new Array() });
state.activeId = id;
saveState();
loadActiveThread();
}
document.getElementById("newThreadBtn").onclick = createNewThread;
document.getElementById("clearBtn").onclick = createNewThread;
document.getElementById("sidebarBtn").onclick = function() { document.getElementById("chatSidebar").classList.toggle("hidden"); };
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
var updatesModal = document.getElementById("updatesModal");
var changelogList = document.getElementById("changelogList");
var releases = new Array(
{ ver: "v7.0 • CURRENT", name: "Slash Commands (/), Smart Summarizer, Trivia & Focus Audio", desc: "Added / autocomplete menu, Ctrl+K / Ctrl+/ shortcuts, paste-to-summarize notes, live OpenTriviaDB game, d20/coin RNG, and Web Audio rain/focus synthesizer." },
{ ver: "v6.0", name: "AI OS Mini-Apps, Visual Cards, Glass Tints & PWA", desc: "Added live image cards, Custom Glass Tints, Pomodoro Timer, To-Do Checklist, Flip Flashcards, and JS Sandbox." },
{ ver: "v5.0", name: "Voice Assistant, Graphing Calculator & Multi-Chat", desc: "Added Mic voice input, Text-to-Speech, HTML5 graphing canvas, and multi-thread sidebar." },
{ ver: "v4.51", name: "500-Website Omni-Registry & Exact Athlete Matching", desc: "Scaled to 500 live web APIs with direct-slug athlete matching." },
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
