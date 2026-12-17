var chatStream = document.getElementById("chatStream");
var chatForm = document.getElementById("chatForm");
var userInput = document.getElementById("userInput");
var voiceEnabled = false;
var lastDeepExtract = null;
var lastSubjectTitle = null;
var uploadedFileCache = null;
var neuralActive = false;

var state = {
  pins: new Array(),
  personaIdx: 0,
  tintIdx: 0,
  xmas: false,
  activeId: "t1",
  threads: new Array({ id: "t1", title: "Untitled Session", msgs: new Array() })
};

try {
  var saved = localStorage.getItem("liquid_ai_v803_max");
  if (saved) state = Object.assign(state, JSON.parse(saved));
} catch (e) {}

function saveState() {
  try { localStorage.setItem("liquid_ai_v803_max", JSON.stringify(state)); } catch (e) {}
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

function speakText(text) {
  if (!voiceEnabled || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  var clean = text.split("*").join("").split("`").join("");
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(clean.slice(0, 320)));
}

/* =========================================================
   1. STEM, STATISTICS, GEOMETRY, PHYSICS & CALCULUS ENGINE
   ========================================================= */
function factorial(n) {
  n = Math.floor(n);
  if (n < 0) return NaN;
  if (n === 0 || n === 1) return 1;
  if (n > 170) return Infinity;
  var res = 1;
  for (var i = 2; i <= n; i++) res *= i;
  return res;
}

function nCr(n, r) {
  if (r < 0 || r > n) return 0;
  return factorial(n) / (factorial(r) * factorial(n - r));
}

function differentiatePolynomial(polyStr) {
  var normalized = polyStr.split(" ").join("").split("-").join("+-");
  var rawTerms = normalized.split("+").filter(function(t) { return t.length > 0; });
  var derivTerms = new Array();

  for (var i = 0; i < rawTerms.length; i++) {
    var term = rawTerms.at(i);
    if (term.indexOf("x") === -1) continue;
    var parts = term.split("x");
    var coefStr = parts.at(0);
    var coef = (coefStr === "" || coefStr === "+") ? 1 : (coefStr === "-" ? -1 : parseFloat(coefStr));
    var exp = 1;
    if (parts.at(1) && parts.at(1).indexOf("^") === 0) {
      exp = parseFloat(parts.at(1).slice(1));
    }
    if (isNaN(coef) || isNaN(exp)) return null;
    var newCoef = Number((coef * exp).toFixed(6));
    var newExp = Number((exp - 1).toFixed(6));
    if (newCoef === 0) continue;

    var piece = "";
    if (newExp === 0) piece = String(newCoef);
    else if (newExp === 1) piece = (newCoef === 1 ? "" : (newCoef === -1 ? "-" : newCoef)) + "x";
    else piece = (newCoef === 1 ? "" : (newCoef === -1 ? "-" : newCoef)) + "x^" + newExp;
    derivTerms.push(piece);
  }

  if (!derivTerms.length) return "0";
  return derivTerms.join(" + ").split("+ -").join("- ");
}

function solveLocalMath(input) {
  var low = input.toLowerCase().trim();

  if (/(mean|average|median|std dev|standard deviation|variance)\s+of\s+/i.test(low)) {
    var numMatches = low.match(/-?\d+(?:\.\d+)?/g);
    if (numMatches && numMatches.length >= 2) {
      var nums = numMatches.map(Number).sort(function(a, b) { return a - b; });
      var count = nums.length;
      var sum = nums.reduce(function(acc, v) { return acc + v; }, 0);
      var mean = sum / count;
      var mid = Math.floor(count / 2);
      var median = count % 2 !== 0 ? nums.at(mid) : (nums.at(mid - 1) + nums.at(mid)) / 2;
      var variance = nums.reduce(function(acc, v) { return acc + Math.pow(v - mean, 2); }, 0) / count;
      var stdDev = Math.sqrt(variance);
      return "**Statistical Analysis (`n = " + count + "`):**\n• **Sorted:** `" + nums.join(", ") + "`\n• **Mean:** `" + Number(mean.toFixed(4)) + "`\n• **Median:** `" + Number(median.toFixed(4)) + "`\n• **Std Dev (`σ`):** `" + Number(stdDev.toFixed(4)) + "`\n• **Variance (`σ²`):** `" + Number(variance.toFixed(4)) + "`";
    }
  }

  var circleMatch = low.match(/(?:area|circumference)\s+of\s+(?:a\s+)?circle\s+(?:with\s+)?(?:radius|r)\s*=?\s*(\d+(?:\.\d+)?)/);
  if (circleMatch) {
    var r = parseFloat(circleMatch.at(1));
    return "**Circle Geometry (`r = " + r + "`):**\n• **Area (`πr²`):** `" + (Math.PI * r * r).toFixed(4) + "`\n• **Circumference (`2πr`):** `" + (2 * Math.PI * r).toFixed(4) + "`";
  }
  var sphereMatch = low.match(/(?:volume|surface area)\s+of\s+(?:a\s+)?sphere\s+(?:with\s+)?(?:radius|r)\s*=?\s*(\d+(?:\.\d+)?)/);
  if (sphereMatch) {
    var rs = parseFloat(sphereMatch.at(1));
    return "**Sphere Geometry (`r = " + rs + "`):**\n• **Volume (`4/3 πr³`):** `" + ((4 / 3) * Math.PI * Math.pow(rs, 3)).toFixed(4) + "`\n• **Surface Area (`4πr²`):** `" + (4 * Math.PI * rs * rs).toFixed(4) + "`";
  }

  var ohmMatch = low.match(/ohm'?s?\s*law\s+(\d+(?:\.\d+)?)\s*v\s+(\d+(?:\.\d+)?)\s*a/);
  if (ohmMatch) {
    var volts = parseFloat(ohmMatch.at(1)), amps = parseFloat(ohmMatch.at(2));
    return "**Tesla Electrical Analysis (`V = IR`, `P = VI`):**\n• **Resistance (`R`):** `" + Number((volts / amps).toFixed(4)) + " Ω`\n• **Power (`P`):** `" + Number((volts * amps).toFixed(4)) + " W`";
  }
  if (low.indexOf("e=mc2") !== -1 || low.indexOf("e = mc^2") !== -1 || low.indexOf("mass energy") !== -1) {
    return "**Einstein Mass–Energy (`E = mc²`):** `1 kg = 8.98755 × 10¹⁶ Joules` (`c = 299,792,458 m/s`)";
  }
  if (low.indexOf("speed of light") !== -1) return "**Speed of Light (`c`):** `299,792,458 m/s`";
  if (low.indexOf("planck") !== -1) return "**Planck's Constant (`h`):** `6.62607015 × 10⁻³⁴ J⋅s`";

  var derivMatch = low.match(/^(?:what is the |find the )?(?:derivative of|differentiate|d\/dx)\s*\(?([0-9x+^.\s-]+)\)?(?:\?)?$/);
  if (derivMatch) {
    var exprD = derivMatch.at(1).trim();
    var resD = differentiatePolynomial(exprD);
    if (resD !== null) return "**Symbolic Derivative (`d/dx`):** `f'(x) = " + resD + "`";
  }

  var intMatch = low.match(/^integrate\s+([0-9x+*/^().\s-]+)\s+from\s+(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)$/);
  if (intMatch) {
    var fnStr = intMatch.at(1).replace(/(\d)\s*x/g, "$1*x").split("^").join("**");
    var aLim = parseFloat(intMatch.at(2)), bLim = parseFloat(intMatch.at(3));
    try {
      var fn = Function("x", '"use strict"; return (' + fnStr + ");");
      var nSteps = 1000, h = (bLim - aLim) / nSteps, sum = fn(aLim) + fn(bLim);
      for (var s = 1; s < nSteps; s++) sum += (s % 2 === 0 ? 2 : 4) * fn(aLim + s * h);
      var area = (h / 3) * sum;
      if (isFinite(area)) return "**Definite Integral:** `" + Number(area.toFixed(6)) + "`";
    } catch (e) {}
  }

  var factMatch = low.match(/^(?:what is |calculate |find )?(?:the )?(?:factorial of (\d+)|(\d+)\s*(?:factorial|!))(?:\?)?$/);
  if (factMatch) {
    var num = parseInt(factMatch.at(1) || factMatch.at(2), 10);
    return "**Factorial:** `" + num + "! = " + factorial(num).toLocaleString() + "`";
  }
  var combMatch = low.match(/(\d+)\s*(?:choose|ncr|c)\s*(\d+)/);
  if (combMatch) {
    var cn = parseInt(combMatch.at(1), 10), cr = parseInt(combMatch.at(2), 10);
    return "**Combinations (`" + cn + "C" + cr + "`):** `" + Math.round(nCr(cn, cr)).toLocaleString() + "`";
  }

  var cleanMath = low
    .replace(/(what is x|find x|solve for x|solve|calculate|compute|evaluate|what is|math:|\?)/gi, "")
    .split("×").join("*").split("÷").join("/").split("^").join("**")
    .replace(/\bsquare root of\s+(\d+(?:\.\d+)?)/g, "Math.sqrt($1)")
    .trim();

  if (cleanMath.indexOf("=") !== -1 && cleanMath.indexOf("x") !== -1) {
    var eqMatch = cleanMath.match(/[0-9x+*/().\s-]+=[0-9x+*/().\s-]+/);
    if (eqMatch) {
      var sides = eqMatch.at(0).trim().split("=");
      if (sides.length === 2) {
        var prep = function(s) {
          return s.replace(/(\d)\s*x/g, "$1*x").replace(/x\s*(\d)/g, "x*$1").split(")x").join(")*x").split("x(").join("x*(");
        };
        try {
          var f = Function("x", '"use strict"; return (' + prep(sides.at(0)) + ") - (" + prep(sides.at(1)) + ");");
          var f0 = f(0), f1 = f(1), fNeg1 = f(-1);
          var a = (f1 + fNeg1 - 2 * f0) / 2, b = (f1 - fNeg1) / 2, c = f0;
          if (Math.abs(a) > 1e-10) {
            var disc = b * b - 4 * a * c;
            if (disc < 0) {
              return "**Complex Roots:** `x = " + (-b / (2 * a)).toFixed(4) + " ± " + (Math.sqrt(-disc) / (2 * a)).toFixed(4) + "i`";
            }
            return "**Quadratic Roots:** `x = " + Number(((-b + Math.sqrt(disc)) / (2 * a)).toFixed(6)) + "` and `x = " + Number(((-b - Math.sqrt(disc)) / (2 * a)).toFixed(6)) + "`";
          }
          if (Math.abs(b) > 1e-10) {
            return "**Linear Solution:** `x = " + Number((-c / b).toFixed(6)) + "`";
          }
        } catch (e) {}
      }
    }
  }

  var withInlineFact = cleanMath.replace(/(\d+)!/g, function(_, nStr) {
    return String(factorial(parseInt(nStr, 10)));
  });

  var mathExpr = withInlineFact
    .replace(/(\d)\s*x\s*(\d)/g, "$1*$2")
    .split("sqrt(").join("Math.sqrt(")
    .split("sin(").join("Math.sin(")
    .split("cos(").join("Math.cos(")
    .split("tan(").join("Math.tan(")
    .split("log(").join("Math.log10(")
.split("ln(").join("Math.log(")
.replace(/\bpi\b/g, "Math.PI")
.replace(/\be\b/g, "Math.E")
.trim();
if (/[0-9]/.test(mathExpr) && /[+*/%-]|Math./.test(mathExpr)) {
try {
var ans = Function('"use strict"; return (' + mathExpr + ")")();
if (typeof ans === "number" && isFinite(ans)) return "Result: " + Number(ans.toFixed(8)) + "";
} catch (e) {}
}
return null;
}/* =========================================================
   2. DEDUCTIVE REASONING, CONTEXT LOCKING, APIS & CONTROLS
   ========================================================= */
function repairQueryComprehension(raw) {
  var cleaned = raw.split("(").join(" ").split(")").join(" ").replace(/\s+/g, " ").trim();
  if (lastSubjectTitle && /\b(he|she|it|they|him|her)\b/i.test(cleaned)) {
    cleaned = cleaned.replace(/\b(he|she|it|they|him|her)\b/gi, lastSubjectTitle);
  }
  return cleaned;
}

function cleanSentences(rawText, maxSentences) {
  if (!rawText) return "";
  var parts = rawText.replace(/\s+/g, " ").trim().split(". ");
  var picked = parts.slice(0, maxSentences).join(". ");
  if (picked && picked.slice(-1) !== ".") picked += ".";
  return picked;
}

function extractBestMatchingSentences(fullText, questionLow, fallbackCount) {
  var sentences = fullText.split(". ");
  var stopWords = new Array("what", "when", "where", "who", "why", "how", "is", "are", "was", "were", "the", "a", "an", "in", "on", "of", "to", "for", "and", "there", "chance", "will", "win", "does", "did", "can", "could", "about", "tell", "me");
  var qWords = questionLow.replace(/[^a-z0-9\s]/g, "").split(" ").filter(function(w) {
    return w.length > 2 && stopWords.indexOf(w) === -1;
  });

  if (!qWords.length) return cleanSentences(fullText, fallbackCount);

  var scored = sentences.map(function(s) {
    var sLow = s.toLowerCase();
    var score = 0;
    qWords.forEach(function(qw) {
      if (sLow.indexOf(qw) !== -1) score += 2;
    });
    if (/(born|19\d\d|20\d\d|won|award|champion|record|ballon|invented|discovered)/i.test(sLow)) score += 1;
    return { text: s, score: score };
  });

  scored.sort(function(a, b) { return b.score - a.score; });
  if (scored.at(0) && scored.at(0).score > 0) {
    var top = scored.slice(0, fallbackCount).filter(function(item) { return item.score > 0; }).map(function(item) { return item.text; }).join(". ");
    return top.slice(-1) === "." ? top : top + ".";
  }
  return cleanSentences(fullText, fallbackCount);
}

async function queryDeepWikipedia(searchPhrase, originalQuestion, lockSubject) {
  var queryToRun = lockSubject || searchPhrase;
  var searchUrl = u(["en", "wikipedia", "org"], ["w", "api.php"]) +
    "?action=query&list=search&srsearch=" + encodeURIComponent(queryToRun) +
    "&srlimit=3&format=json&origin=*";
  var sData = await getJsonFast(searchUrl, 3500);
  if (!sData || !sData.query || !sData.query.search || !sData.query.search.length) return null;

  var bestTitle = sData.query.search.at(0).title;
  var pageUrl = u(["en", "wikipedia", "org"], ["w", "api.php"]) +
    "?action=query&titles=" + encodeURIComponent(bestTitle) +
    "&prop=extracts|pageimages&pithumbsize=440&exchars=3200&explaintext=true&format=json&origin=*";
  var pData = await getJsonFast(pageUrl, 3500);
  if (!pData || !pData.query || !pData.query.pages) return null;

  var pageIds = Object.keys(pData.query.pages);
  var page = pData.query.pages[pageIds.at(0)];
  if (!page || !page.extract) return null;

  lastDeepExtract = page.extract;
  if (!lockSubject) lastSubjectTitle = page.title;

  var fullText = page.extract.replace(/\s+/g, " ").trim();
  var qLow = (originalQuestion || "").toLowerCase();
  var isDirectBio = /^(show me |picture of |who is |who was |what is )?[a-z0-9\s.'-]+$/i.test(originalQuestion.trim()) && originalQuestion.trim().split(" ").length <= 4;
  var targetedSummary = isDirectBio ? cleanSentences(fullText, 3) : extractBestMatchingSentences(fullText, qLow, 3);

  return {
    title: page.title,
    text: targetedSummary,
    img: page.thumbnail ? page.thumbnail.source : null,
    source: { label: "Wikipedia: " + page.title, url: u(["en", "wikipedia", "org"], ["wiki", encodeURIComponent(page.title.replace(/ /g, "_"))]) }
  };
}

async function queryLiveMarkets(qLow) {
  var cryptoPairs = { "bitcoin": "BTC-USD", "btc": "BTC-USD", "ethereum": "ETH-USD", "eth": "ETH-USD", "solana": "SOL-USD", "sol": "SOL-USD" };
  for (var cKey in cryptoPairs) {
    if (new RegExp("\\b" + cKey + "\\b").test(qLow)) {
      var pair = cryptoPairs[cKey];
      var cbData = await getJsonFast(u(["api", "coinbase", "com"], ["v2", "prices", pair, "spot"]), 3000);
      if (cbData && cbData.data && cbData.data.amount) {
        var amt = parseFloat(cbData.data.amount);
        return {
          text: "**" + pair + " Live Spot Price:** `$" + amt.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " USD`",
          sources: new Array({ label: "Coinbase Live", url: u(["www", "coinbase", "com"], ["price", cKey]) })
        };
      }
    }
  }
  return null;
}

async function queryEspnLiveScores(qLow) {
  var path = null, label = null;
  if (qLow.indexOf("manchester") !== -1 || qLow.indexOf("premier league") !== -1 || qLow.indexOf("arsenal") !== -1) { path = "soccer/eng.1"; label = "Premier League"; }
  else if (qLow.indexOf("nba") !== -1 || qLow.indexOf("lakers") !== -1 || qLow.indexOf("celtics") !== -1) { path = "basketball/nba"; label = "NBA"; }
  else if (qLow.indexOf("nfl") !== -1 || qLow.indexOf("chiefs") !== -1) { path = "football/nfl"; label = "NFL"; }
  if (!path) return null;

  var data = await getJsonFast(u(["site", "api", "espn", "com"], ["apis", "site", "v2", "sports", path, "scoreboard"]), 3500);
  if (!data || !data.events || !data.events.length) return null;

  var lines = data.events.slice(0, 4).map(function(ev) {
    var comp = ev.competitions && ev.competitions.at(0);
    if (!comp || !comp.competitors) return "• " + ev.name;
    var t1 = comp.competitors.at(0), t2 = comp.competitors.at(1);
    return "• **" + t1.team.shortDisplayName + "** `" + t1.score + "` – `" + t2.score + "` **" + t2.team.shortDisplayName + "** (" + ev.status.type.shortDetail + ")";
  });
  return {
    text: "**" + label + " Scores (ESPN):**\n" + lines.join("\n"),
    sources: new Array({ label: "ESPN " + label, url: u(["www", "espn", "com"], [""]) })
  };
}

function renderProceduralArtCanvas(bubble, promptText) {
  var canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 300;
  canvas.className = "visual-card-img";
  bubble.appendChild(canvas);

  var ctx = canvas.getContext("2d");
  var low = promptText.toLowerCase();
  var sky = ctx.createLinearGradient(0, 0, 0, 300);
  if (low.indexOf("sunset") !== -1) {
    sky.addColorStop(0, "#1e1b4b"); sky.addColorStop(0.55, "#be185d"); sky.addColorStop(1, "#f59e0b");
  } else {
    sky.addColorStop(0, "#0284c7"); sky.addColorStop(0.6, "#38bdf8"); sky.addColorStop(1, "#e0f2fe");
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 480, 300);

  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.beginPath(); ctx.arc(360, 86, 34, 0, Math.PI * 2); ctx.fill();

  for (var b = 0; b < 14; b++) {
    var bx = b * 36, bh = 75 + ((b * 47) % 130);
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(bx, 300 - bh, 32, bh);
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.font = "600 11px -apple-system, sans-serif";
  ctx.fillText("Liquid Studio Canvas • " + promptText.slice(0, 42), 14, 286);
}

function handleCodeGeneration(rawQuery) {
  var low = rawQuery.toLowerCase();
  if (low.indexOf("binary search") !== -1) {
    return {
      text: "**Python — Binary Search:**",
      code: "def binary_search(arr, target):\n    low, high = 0, len(arr) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if arr[mid] == target:\n            return mid\n        elif arr[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1"
    };
  }
  return {
    text: "**Python — Starter Script:**",
    code: "def main():\n    items = list(x ** 2 for x in range(1, 6))\n    print('Output:', items)\n\nif __name__ == '__main__':\n    main()"
  };
}

async function generateIntelligentAnswer(rawQuery) {
  var repaired = repairQueryComprehension(rawQuery);
  var low = repaired.toLowerCase();
  var hasPronounFollowUp = Boolean(lastSubjectTitle && /\b(he|she|it|they|him|her)\b/i.test(rawQuery));

  if (/^(generate|create|draw|make)\s+(an?\s+)?(image|picture|photo|art)\s+(of\s+)?/i.test(repaired)) {
    var prompt = repaired.replace(/^(generate|create|draw|make)\s+(an?\s+)?(image|picture|photo|art)\s+(of\s+)?/i, "").trim();
    return { text: "**Generated Visual:** `" + prompt + "`", artPrompt: prompt };
  }

  if (/(write|generate|create)\s+.*(code|script|python|javascript|html)/i.test(low)) {
    return handleCodeGeneration(repaired);
  }

  if (/(bitcoin|btc|ethereum|eth|solana|sol|price)/i.test(low)) {
    var mkt = await queryLiveMarkets(low);
    if (mkt) return mkt;
  }

  if (/(score|game|nba|nfl|premier league|manchester|arsenal|lakers)/i.test(low)) {
    var espn = await queryEspnLiveScores(low);
    if (espn) return espn;
  }

  if (low.indexOf("compare ") === 0 || low.indexOf("difference between ") === 0) {
    var cleanComp = repaired.replace(/^(compare|difference between)\s+/i, "").replace(/[?.!]+$/g, "");
    var items = cleanComp.split(/\s+and\s+|\s+vs\.?\s+/i);
    if (items.length === 2) {
      var pair = await Promise.all(new Array(queryDeepWikipedia(items.at(0).trim(), repaired, null), queryDeepWikipedia(items.at(1).trim(), repaired, null)));
      if (pair.at(0) && pair.at(1)) {
        return {
          text: "**" + pair.at(0).title + " vs. " + pair.at(1).title + "**\n• **" + pair.at(0).title + ":** " + pair.at(0).text + "\n• **" + pair.at(1).title + ":** " + pair.at(1).text,
          sources: new Array(pair.at(0).source, pair.at(1).source)
        };
      }
    }
  }

  // Analytical & Predictive Reasoning ("Is there a chance...", "Will X win...", "Could...")
  if (/^(is there a chance|will |would |could |can |do you think)/i.test(low)) {
    var topicClean = repaired.replace(/^(is there a chance|will|would|could|can|do you think)\s+/i, "").replace(/\?/g, "").trim();
var lockedEntity = hasPronounFollowUp ? lastSubjectTitle : null;
var subjectWiki = await queryDeepWikipedia(lockedEntity || topicClean, repaired, lockedEntity);
if (subjectWiki) {
var analysis = "Analytical Assessment — " + subjectWiki.title + "\n" +
"• Verified Context: " + subjectWiki.text + "\n" +
"• Deductive Reasoning: Whether " + topicClean + " happens depends on sustained statistical output, major team/international silverware, and voter consensus—making " + subjectWiki.title + " a strong contender whenever individual production aligns with championship titles.";
return {
text: analysis,
sources: new Array(subjectWiki.source)
};
}
}
var wantsImage = low.indexOf("show me") === 0 || low.indexOf("picture of") === 0;
var cleanSubject = repaired.replace(/^(can you |please |show me |picture of |tell me |explain |what is |when was |where is |who is |who was |why is |how does )/gi, "").replace(/[?.!]+$/g, "").trim();
if (!cleanSubject) return null;
var locked = hasPronounFollowUp ? lastSubjectTitle : null;
var wiki = await queryDeepWikipedia(cleanSubject, repaired, locked);
if (wiki) {
var extra = neuralActive ? "\n\nHybrid Context: Locked " + wiki.title + " in memory for follow-up questions." : "";
return { text: "" + wiki.title + "\n" + wiki.text + extra, img: wantsImage ? wiki.img : null, sources: new Array(wiki.source) };
}
return null;
}
function drawMessage(text, who, wType, wArg, imgUrl, sources, codeStr, artPrompt) {
var displayText = text;
if (who === "bot" && !wType && text.indexOf("Thinking") === -1) {
var p = personas.at(state.personaIdx || 0);
if (p && p.prefix && displayText.indexOf(p.prefix) !== 0) displayText = p.prefix + displayText;
}
var row = document.createElement("div");
row.className = "msg " + who;
var bub = document.createElement("div");
bub.className = "bubble";
var safe = displayText.split("&").join("&").split("<").join("<").split(">").join(">");
var b = safe.split("**");
for (var i = 1; i < b.length; i += 2) b[i] = "" + b.at(i) + "";
var c = b.join("").split("`");
for (var j = 1; j < c.length; j += 2) c[j] = "" + c.at(j) + "";
bub.innerHTML = c.join("");
if (codeStr) {
var pre = document.createElement("pre");
pre.className = "code-block";
pre.textContent = codeStr;
bub.appendChild(pre);
}
if (artPrompt) renderProceduralArtCanvas(bub, artPrompt);
else if (imgUrl) {
var img = document.createElement("img");
img.src = imgUrl;
img.className = "visual-card-img";
bub.appendChild(img);
}
if (sources && sources.length > 0) {
var sStrip = document.createElement("div");
sStrip.className = "source-strip";
sources.forEach(function(src) {
var a = document.createElement("a");
a.className = "source-pill";
a.href = src.url;
a.target = "_blank";
a.rel = "noopener";
a.textContent = src.label;
sStrip.appendChild(a);
});
bub.appendChild(sStrip);
}
if (who === "bot" && text.indexOf("Thinking") === -1) {
var bar = document.createElement("div");
bar.className = "bubble-actions";
var copyBtn = document.createElement("button");
copyBtn.type = "button";
copyBtn.className = "act-chip";
copyBtn.textContent = "Copy";
copyBtn.onclick = function() {
navigator.clipboard.writeText(codeStr || text);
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
if (!list) return;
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
del.title = "Delete session";
del.textContent = "×";
del.onclick = function(e) {
e.stopPropagation();
state.threads = state.threads.filter(function(t) { return t.id !== th.id; });
if (!state.threads.length) state.threads.push({ id: "t" + Date.now(), title: "Untitled Session", msgs: new Array() });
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
var welcome = document.getElementById("welcomeState");
if (!th.msgs.length) {
if (welcome) welcome.style.display = "block";
} else {
if (welcome) welcome.style.display = "none";
th.msgs.forEach(function(m) { drawMessage(m.text, m.who, m.wType, m.wArg, m.img, m.sources, m.code, m.artPrompt); });
}
renderSidebar();
}
async function handleSend(rawText) {
var clean = rawText.trim();
if (!clean) return;
var welcome = document.getElementById("welcomeState");
if (welcome) welcome.style.display = "none";
var th = getActiveThread();
if (th.title === "Untitled Session") th.title = clean.slice(0, 26);
th.msgs.push({ who: "user", text: clean });
drawMessage(clean, "user");
renderSidebar();
var norm = clean.indexOf("/") === 0 ? clean.slice(1) : clean;
var low = norm.toLowerCase();
if (low === "help") {
var hTxt = "Workspace Commands (v8.03)\n• Stats & Geometry: mean, median, std dev of 12, 18, 25, 30, 45, area of circle with radius 5, volume of sphere with radius 3\n• Physics & Calculus: e = mc^2, ohms law 120V 15A, derivative of 3x^4 - 5x^2 + 7x, integrate x^2 from 0 to 3, 6 factorial\n• Context-Locked Follow-Ups: Ask Erling Haaland then Is there a chance he will win the Ballon d'Or? or When was he born?";
th.msgs.push({ who: "bot", text: hTxt });
saveState();
drawMessage(hTxt, "bot");
return;
}
var thinking = drawMessage("Thinking...", "bot");
try {
var mathAns = solveLocalMath(norm);
if (mathAns) {
th.msgs.push({ who: "bot", text: mathAns });
saveState();
if (thinking && thinking.parentNode) thinking.parentNode.remove();
drawMessage(mathAns, "bot");
speakText(mathAns);
return;
}
var res = await generateIntelligentAnswer(norm);
var outText = res ? res.text : "Try asking a math, statistics, physics, crypto, sports, or Wikipedia question!";
th.msgs.push({ who: "bot", text: outText, img: res ? res.img : null, sources: res ? res.sources : null, code: res ? res.code : null, artPrompt: res ? res.artPrompt : null });
saveState();
if (thinking && thinking.parentNode) thinking.parentNode.remove();
drawMessage(outText, "bot", null, null, res ? res.img : null, res ? res.sources : null, res ? res.code : null, res ? res.artPrompt : null);
speakText(outText);
} catch (err) {
if (thinking && thinking.parentNode) thinking.parentNode.remove();
drawMessage("Recovered: " + err.message + "", "bot");
}
}
if (chatForm) {
chatForm.onsubmit = function(e) {
e.preventDefault();
var val = userInput.value;
userInput.value = "";
handleSend(val);
};
}
var quickBar = document.getElementById("quickBar");
if (quickBar) {
quickBar.onclick = function(e) {
if (e.target.tagName === "BUTTON") handleSend(e.target.getAttribute("data-q"));
};
}
var controlsBtn = document.getElementById("controlsBtn");
var controlsPopover = document.getElementById("controlsPopover");
if (controlsBtn && controlsPopover) {
controlsBtn.onclick = function(e) { e.stopPropagation(); controlsPopover.classList.toggle("open"); };
document.addEventListener("click", function(e) {
if (!controlsPopover.contains(e.target) && e.target !== controlsBtn) controlsPopover.classList.remove("open");
});
}
var neuralBtn = document.getElementById("neuralBtn");
if (neuralBtn) {
neuralBtn.onclick = function() {
neuralActive = !neuralActive;
neuralBtn.textContent = neuralActive ? "On (Hybrid)" : "Off";
neuralBtn.classList.toggle("active", neuralActive);
if (neuralActive) drawMessage("Hybrid Neural-Symbolic Engine Active (v8.03)", "bot");
};
}
var themeBtn = document.getElementById("themeBtn");
if (themeBtn) {
themeBtn.onclick = function() {
var dark = document.body.classList.toggle("dark-mode");
document.documentElement.classList.toggle("dark-mode", dark);
this.textContent = dark ? "Dark" : "Light";
};
}
var pBtn = document.getElementById("personaBtn");
if (pBtn) {
pBtn.textContent = personas.at(state.personaIdx || 0).label;
pBtn.onclick = function() {
state.personaIdx = ((state.personaIdx || 0) + 1) % personas.length;
pBtn.textContent = personas.at(state.personaIdx).label;
saveState();
};
}
var tints = new Array({ cls: "", label: "Studio Neutral" }, { cls: "tint-glacier", label: "Glacier Mist" }, { cls: "tint-sand", label: "Warm Sand" });
var gtBtn = document.getElementById("glassThemeBtn");
if (gtBtn) {
gtBtn.onclick = function() {
state.tintIdx = (state.tintIdx + 1) % tints.length;
document.body.classList.remove("tint-glacier", "tint-sand");
var cur = tints.at(state.tintIdx);
if (cur.cls) document.body.classList.add(cur.cls);
this.textContent = cur.label;
saveState();
};
}
var voBtn = document.getElementById("voiceOutBtn");
if (voBtn) {
voBtn.onclick = function() {
voiceEnabled = !voiceEnabled;
this.textContent = voiceEnabled ? "On" : "Off";
this.classList.toggle("active", voiceEnabled);
};
}
var xmasBtn = document.getElementById("xmasBtn");
function applyXmas(on) {
var old = document.getElementById("snowLayer");
if (old) old.remove();
if (xmasBtn) { xmasBtn.textContent = on ? "On" : "Off"; xmasBtn.classList.toggle("active", on); }
if (on) {
var layer = document.createElement("div");
layer.id = "snowLayer";
layer.className = "snow-layer";
for (var i = 0; i < 24; i++) {
var fl = document.createElement("div");
fl.className = "snowflake";
fl.textContent = "•";
fl.style.left = (Math.random() * 100) + "%";
fl.style.fontSize = (7 + Math.random() * 7) + "px";
fl.style.animationDuration = (6 + Math.random() * 6) + "s";
fl.style.animationDelay = (Math.random() * 5) + "s";
layer.appendChild(fl);
}
document.body.appendChild(layer);
}
}
if (xmasBtn) xmasBtn.onclick = function() { state.xmas = !state.xmas; saveState(); applyXmas(state.xmas); };
var expBtn = document.getElementById("exportBtn");
if (expBtn) {
expBtn.onclick = function() {
var th = getActiveThread();
var lines = th.msgs.map(function(m) { return m.who.toUpperCase() + ": " + m.text; }).join("\n\n");
var a = document.createElement("a");
a.href = URL.createObjectURL(new Blob(new Array(lines || "Empty"), { type: "text/plain" }));
a.download = "Liquid-AI-v8.03-Session.txt";
a.click();
};
}
var newThreadBtn = document.getElementById("newThreadBtn");
if (newThreadBtn) {
newThreadBtn.onclick = function() {
var id = "t" + Date.now();
state.threads.unshift({ id: id, title: "Untitled Session", msgs: new Array() });
state.activeId = id;
saveState();
loadActiveThread();
};
}
var sidebarBtn = document.getElementById("sidebarBtn");
if (sidebarBtn) {
sidebarBtn.onclick = function() {
var sb = document.getElementById("chatSidebar");
if (sb) sb.classList.toggle("hidden");
};
}
var updatesModal = document.getElementById("updatesModal");
var changelogList = document.getElementById("changelogList");
var releases = new Array(
  { ver: "v??.?? • Planned", name: "2027 – 2028", desc: "Full platform architecture overhaul." },
  { ver: "v10.0 • Planned", name: "March 1, 2027", desc: "Major milestone release." },
  { ver: "v9.0b • Planned", name: "February 22, 2027", desc: "Desktop optimizations for macOS, Windows, and Linux." },
  { ver: "v9.0a • Planned", name: "February 1, 2027", desc: "Core performance preparation for v10.0." },
  { ver: "vNY • Next Planned Release", name: "January 1, 2027 — New Year Major Edition", desc: "Multi-document synthesis workspace, interactive spreadsheet tables, and expanded neural reasoning." },
  { ver: "v8.03 • Current Release", name: "December 17, 2026 — Context-Locked Deductive Engine", desc: "Added context-locked follow-up memory, sentence-level question extraction, analytical assessment reasoning, and Statistics & Geometry solvers." },
  { ver: "v8.02", name: "Hybrid Neural-Symbolic Engine", desc: "Added Hybrid Neural Engine toggle in Controls, creative story & idea synthesizer, and timeout-protected API pipeline." },
  { ver: "v8.01", name: "Einstein & Tesla Physics, Live Markets & Studio Canvas", desc: "Added Einstein relativity & Tesla electrical engineering solvers, Coinbase live crypto spot API, verified equity briefs, and HTML5 Studio Canvas art." },
  { ver: "v8.00c", name: "Dual-Engine Visuals & Photo Lookup", desc: "Introduced procedural canvas art rendering and ESPN team scoreboards." },
  { ver: "v8.00b", name: "Symbolic Calculus, Image & Code Gen", desc: "Added polynomial derivatives, Simpson's rule integrals, factorials/combinations, and code generation." },
  { ver: "v8.00a", name: "Multi-Source Intelligence Engine", desc: "Upgraded to parallel live sources (Wikipedia, DuckDuckGo, Open-Meteo) and fuzzy typo repair." },
  { ver: "v7.99", name: "Studio Liquid Glass Redesign", desc: "Architectural frosted glass UI, unified Controls popover, and file attachment reader." },
  { ver: "v7.51", name: "Math & Comprehension Engine", desc: "Added linear equation solver, scientific functions, and side-by-side topic comparisons." },
  { ver: "v7.0", name: "Command Menu & Utilities", desc: "Added slash command autocomplete, summarization tools, and live trivia." },
  { ver: "v6.0", name: "Workspace Mini-Apps", desc: "Added focus timer, task checklist, flashcards, and surface tint presets." },
  { ver: "v5.0 • Archived", name: "Scrapped Prototype", desc: "Experimental build archived prior to v6.0." },
  { ver: "v4.0", name: "Voice & Graphing", desc: "Added dictation, speech synthesis, interactive graphing canvas, and multi-thread sidebar." },
  { ver: "v3.0", name: "Expanded Knowledge Index", desc: "Connected 500+ live data endpoints and athlete profiles." },
  { ver: "v2.0", name: "Translucent Glass Redesign", desc: "Introduced frosted backdrop blur and dark mode." },
  { ver: "v1.0", name: "Initial Release", desc: "Client-side algebra solver and local memory." }
);

if (changelogList) {
releases.forEach(function(r) {
var card = document.createElement("div");
card.className = "rel-card";
var b = document.createElement("div"); b.className = "rel-badge"; b.textContent = r.ver;
var h = document.createElement("h3"); h.textContent = r.name;
var p = document.createElement("p"); p.textContent = r.desc;
card.appendChild(b); card.appendChild(h); card.appendChild(p);
changelogList.appendChild(card);
});
}
var updatesBtn = document.getElementById("updatesBtn");
var closeModalBtn = document.getElementById("closeModalBtn");
if (updatesBtn && updatesModal) {
updatesBtn.onclick = function() { if (controlsPopover) controlsPopover.classList.remove("open"); updatesModal.classList.add("open"); };
}
if (closeModalBtn && updatesModal) {
closeModalBtn.onclick = function() { updatesModal.classList.remove("open"); };
updatesModal.onclick = function(e) { if (e.target === updatesModal) updatesModal.classList.remove("open"); };
}
applyXmas(Boolean(state.xmas));
loadActiveThread();
