/* Sint Team Nederland — spelletjes */

/* Record opslaan in de browser (werkt niet overal, dus voorzichtig) */
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} }
};

/* Confetti bij een goede score */
function confetti(amount = 80) {
  const layer = document.getElementById("confetti");
  if (!layer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#f5c542", "#b3121b", "#fff7e6", "#ffe28a", "#7a0c12"];
  for (let i = 0; i < amount; i++) {
    const c = document.createElement("span");
    c.className = "confetti";
    c.style.left = Math.random() * 100 + "vw";
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = 2 + Math.random() * 2 + "s";
    c.style.animationDelay = Math.random() * 0.5 + "s";
    c.style.setProperty("--x", (Math.random() * 200 - 100) + "px");
    c.style.setProperty("--r", (Math.random() * 1080) + "deg");
    layer.appendChild(c);
    setTimeout(() => c.remove(), 4600);
  }
}

const shuffle = arr => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/* =========================================================
   Spel 1: Pepernoten vangen
   ========================================================= */
(() => {
  const canvas = document.getElementById("catch-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  // Op een telefoon een staand speelveld, op een computer een liggend
  if (canvas.parentElement.clientWidth < 600) { canvas.width = 420; canvas.height = 600; }
  const W = canvas.width, H = canvas.height;
  const overlay = document.getElementById("catch-overlay");
  const elScore = document.getElementById("catch-score");
  const elTime = document.getElementById("catch-time");
  const elBest = document.getElementById("catch-best");
  const startBtn = document.getElementById("catch-start");
  const title = document.getElementById("catch-title");
  const text = document.getElementById("catch-text");

  const GAME_TIME = 30;
  let best = parseInt(store.get("sta-catch-best") || "0", 10);
  elBest.textContent = best;

  const sack = { x: W / 2, y: H - 55, w: 110, h: 70, target: W / 2 };
  let items = [], pops = [], score = 0, timeLeft = GAME_TIME, running = false;
  let lastSpawn = 0, lastTime = 0, startTime = 0;
  const keys = {};

  const TYPES = [
    { emoji: "", pepernoot: true, points: 1, weight: 70, size: 34 },
    { emoji: "🪙", points: 5, weight: 10, size: 34 },
    { emoji: "🧦", points: -3, weight: 20, size: 36 }
  ];
  const pickType = () => {
    let r = Math.random() * 100;
    for (const t of TYPES) { if ((r -= t.weight) < 0) return t; }
    return TYPES[0];
  };

  // Achtergrond: daken bij nacht
  const stars = Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.55, r: Math.random() * 1.6 + 0.4 }));
  const roofs = [];
  for (let x = -20; x < W + 40; ) {
    const w = 70 + Math.random() * 60, h = 70 + Math.random() * 70;
    roofs.push({ x, w, h, chimney: Math.random() < 0.6 });
    x += w - 4;
  }

  function drawBackground(t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1b0306"); g.addColorStop(1, "#5a0a10");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // maan
    ctx.fillStyle = "#ffe9a8";
    ctx.beginPath(); ctx.arc(W - 90, 80, 38, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1b0306";
    ctx.beginPath(); ctx.arc(W - 74, 70, 34, 0, Math.PI * 2); ctx.fill();
    // sterren die twinkelen
    stars.forEach((s, i) => {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t / 500 + i);
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    // daken
    roofs.forEach(r => {
      const top = H - r.h;
      ctx.fillStyle = "#2a0408";
      ctx.fillRect(r.x, top, r.w, r.h);
      ctx.beginPath();
      ctx.moveTo(r.x - 4, top); ctx.lineTo(r.x + r.w / 2, top - 30); ctx.lineTo(r.x + r.w + 4, top); ctx.closePath();
      ctx.fill();
      if (r.chimney) ctx.fillRect(r.x + r.w * 0.68, top - 34, 12, 26);
      ctx.fillStyle = "rgba(245,197,66,.55)";
      ctx.fillRect(r.x + r.w * 0.25, top + 18, 12, 14);
      ctx.fillRect(r.x + r.w * 0.6, top + 18, 12, 14);
    });
  }

  function drawPepernoot() {
    const g = ctx.createRadialGradient(-5, -6, 2, 0, 0, 16);
    g.addColorStop(0, "#d9995a"); g.addColorStop(1, "#8a4f22");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(60,30,10,.45)";
    [[-6, -2], [4, -5], [2, 5], [-3, 6], [7, 2]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); });
  }

  function drawSack() {
    const { x, y, w, h } = sack;
    ctx.save();
    ctx.translate(x, y);
    // zak
    ctx.fillStyle = "#8a5a2b";
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2 + 10);
    ctx.quadraticCurveTo(-w / 2 - 12, h / 2, 0, h / 2);
    ctx.quadraticCurveTo(w / 2 + 12, h / 2, w / 2, -h / 2 + 10);
    ctx.closePath(); ctx.fill();
    // opening
    ctx.fillStyle = "#3d2412";
    ctx.beginPath(); ctx.ellipse(0, -h / 2 + 10, w / 2, 12, 0, 0, Math.PI * 2); ctx.fill();
    // touw
    ctx.strokeStyle = "#f5c542"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-w / 2 + 6, -h / 2 + 22); ctx.quadraticCurveTo(0, -h / 2 + 34, w / 2 - 6, -h / 2 + 22); ctx.stroke();
    // logo-stip
    ctx.fillStyle = "#b3121b";
    ctx.beginPath(); ctx.arc(0, 12, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f5c542"; ctx.font = "bold 14px Georgia"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("S", 0, 13);
    ctx.restore();
  }

  function spawn(now) {
    const elapsed = (now - startTime) / 1000;
    const interval = Math.max(260, 700 - elapsed * 16); // steeds sneller
    if (now - lastSpawn > interval) {
      lastSpawn = now;
      const t = pickType();
      items.push({
        ...t,
        x: 30 + Math.random() * (W - 60),
        y: -30,
        vy: 140 + Math.random() * 80 + elapsed * 6,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 4
      });
    }
  }

  function update(dt, now) {
    // besturing met toetsen
    if (keys.ArrowLeft || keys.a) sack.target -= 520 * dt;
    if (keys.ArrowRight || keys.d) sack.target += 520 * dt;
    sack.target = Math.max(sack.w / 2, Math.min(W - sack.w / 2, sack.target));
    sack.x += (sack.target - sack.x) * Math.min(1, dt * 14);

    spawn(now);
    items.forEach(it => { it.y += it.vy * dt; it.rot += it.vr * dt; });
    items = items.filter(it => {
      const caught = it.y > sack.y - sack.h / 2 - 6 && it.y < sack.y + 10 && Math.abs(it.x - sack.x) < sack.w / 2 + 6;
      if (caught) {
        score = Math.max(0, score + it.points);
        pops.push({ x: it.x, y: sack.y - 40, text: (it.points > 0 ? "+" : "") + it.points, life: 1, good: it.points > 0 });
        elScore.textContent = score;
        return false;
      }
      return it.y < H + 40;
    });
    pops.forEach(p => { p.y -= 50 * dt; p.life -= dt * 1.4; });
    pops = pops.filter(p => p.life > 0);

    timeLeft = Math.max(0, GAME_TIME - (now - startTime) / 1000);
    elTime.textContent = Math.ceil(timeLeft);
    if (timeLeft <= 0) end();
  }

  function draw(now) {
    drawBackground(now);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    items.forEach(it => {
      ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.rot);
      if (it.pepernoot) { drawPepernoot(); ctx.restore(); return; }
      ctx.font = it.size + "px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
      ctx.fillText(it.emoji, 0, 0);
      ctx.restore();
    });
    drawSack();
    pops.forEach(p => {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.good ? "#f5c542" : "#ff8080";
      ctx.font = "bold 28px Nunito, sans-serif";
      ctx.fillText(p.text, p.x, p.y);
    });
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt, now);
    draw(now);
    if (running) requestAnimationFrame(loop);
  }

  function start() {
    items = []; pops = []; score = 0; timeLeft = GAME_TIME;
    elScore.textContent = 0; elTime.textContent = GAME_TIME;
    overlay.classList.add("hidden");
    running = true;
    startTime = lastTime = lastSpawn = performance.now();
    requestAnimationFrame(loop);
  }

  function end() {
    running = false;
    let msg;
    if (score > best) {
      best = score; store.set("sta-catch-best", best); elBest.textContent = best;
      msg = "Nieuw record! Sinterklaas is trots op je.";
      if (score > 0) confetti();
    } else if (score >= 30) msg = "Wat een vangst! Piet is helemaal blij.";
    else msg = "Goed geprobeerd! Lukt het je om je record te verbreken?";
    title.textContent = `Je hebt ${score} ${score === 1 ? "punt" : "punten"}!`;
    text.textContent = msg;
    startBtn.textContent = "↻ Nog een keer";
    overlay.classList.remove("hidden");
  }

  // Besturing: muis en vinger
  function pointerTo(e) {
    const r = canvas.getBoundingClientRect();
    sack.target = ((e.clientX - r.left) / r.width) * W;
  }
  canvas.addEventListener("pointermove", pointerTo);
  canvas.addEventListener("pointerdown", pointerTo);
  window.addEventListener("keydown", e => {
    if (!running) return;
    if (["ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
    keys[e.key] = true;
  });
  window.addEventListener("keyup", e => { keys[e.key] = false; });
  startBtn.addEventListener("click", start);

  drawBackground(0);
  drawSack();
})();

/* =========================================================
   Spel 2: Sint-memory
   ========================================================= */
(() => {
  const grid = document.getElementById("memory-grid");
  if (!grid) return;
  const SYMBOLS = ["🎁", "🍬", "🐴", "⛵", "📖", "🍫", "🥕", "⭐"];
  const elMoves = document.getElementById("mem-moves");
  const elPairs = document.getElementById("mem-pairs");
  const elBest = document.getElementById("mem-best");
  const win = document.getElementById("memory-win");
  const winText = document.getElementById("mem-win-text");
  let best = parseInt(store.get("sta-mem-best") || "0", 10);
  if (best) elBest.textContent = best;

  let first = null, lock = false, moves = 0, pairs = 0;

  function build() {
    grid.innerHTML = "";
    first = null; lock = false; moves = 0; pairs = 0;
    elMoves.textContent = 0; elPairs.textContent = "0/8";
    win.classList.remove("show");
    shuffle([...SYMBOLS, ...SYMBOLS]).forEach((sym, i) => {
      const card = document.createElement("button");
      card.className = "mem-card";
      card.dataset.sym = sym;
      card.setAttribute("aria-label", "Verborgen kaartje");
      card.style.animationDelay = i * 0.04 + "s";
      card.innerHTML = `<span class="mem-inner"><span class="mem-front"><img src="logo-${window.STA_SEASON || "sinterklaas"}.png" alt=""></span><span class="mem-back">${sym}</span></span>`;
      card.addEventListener("click", () => flip(card));
      grid.appendChild(card);
    });
  }

  function flip(card) {
    if (lock || card === first || card.classList.contains("flipped")) return;
    card.classList.add("flipped");
    card.setAttribute("aria-label", "Kaartje " + card.dataset.sym);
    if (!first) { first = card; return; }
    moves++; elMoves.textContent = moves;
    if (first.dataset.sym === card.dataset.sym) {
      first.classList.add("matched"); card.classList.add("matched");
      first = null; pairs++;
      elPairs.textContent = pairs + "/8";
      if (pairs === SYMBOLS.length) setTimeout(finish, 500);
    } else {
      lock = true;
      const a = first; first = null;
      setTimeout(() => {
        a.classList.remove("flipped"); card.classList.remove("flipped");
        a.setAttribute("aria-label", "Verborgen kaartje"); card.setAttribute("aria-label", "Verborgen kaartje");
        lock = false;
      }, 850);
    }
  }

  function finish() {
    let extra = "";
    if (!best || moves < best) {
      best = moves; store.set("sta-mem-best", best); elBest.textContent = best;
      extra = " Dat is een nieuw record!";
    }
    winText.textContent = `Je vond alle paren in ${moves} beurten.${extra}`;
    win.classList.add("show");
    confetti();
  }

  document.getElementById("mem-restart").addEventListener("click", build);
  document.getElementById("mem-again").addEventListener("click", build);
  build();
})();

/* =========================================================
   Spel 3: Sinterklaasquiz
   ========================================================= */
(() => {
  const card = document.getElementById("quiz-card");
  if (!card) return;
  const QUESTIONS = [
    { q: "Op welke dag is pakjesavond?", a: ["5 december", "25 december", "1 januari", "11 november"], c: 0 },
    { q: "Hoe komt Sinterklaas naar Nederland?", a: ["Met de stoomboot", "Met het vliegtuig", "Met de trein", "Met een luchtballon"], c: 0 },
    { q: "Uit welk land komt Sinterklaas?", a: ["Spanje", "Frankrijk", "Italië", "Noorwegen"], c: 0 },
    { q: "Wat stop je in je schoen voor het paard van Sinterklaas?", a: ["Een wortel", "Een banaan", "Een koekje", "Een appeltaart"], c: 0 },
    { q: "Hoe heet de hoge hoed van Sinterklaas?", a: ["Een mijter", "Een pet", "Een kroon", "Een helm"], c: 0 },
    { q: "Waarin staat alles over de kinderen?", a: ["In het Grote Boek", "In de krant", "Op de tablet", "In een stripboek"], c: 0 },
    { q: "Over wat rijdt het paard van Sinterklaas 's nachts?", a: ["Over de daken", "Door het bos", "Over het strand", "Onder de grond"], c: 0 },
    { q: "Wat houdt Sinterklaas altijd in zijn hand?", a: ["Een staf", "Een paraplu", "Een bezem", "Een toverstok"], c: 0 },
    { q: "Hoe heten de kleine ronde koekjes die de Pieten strooien?", a: ["Kruidnoten", "Stroopwafels", "Oliebollen", "Poffertjes"], c: 0 },
    { q: "Wat doen kinderen 's avonds bij de schoorsteen of kachel?", a: ["Hun schoen zetten", "Een kaars aansteken", "Een kerstboom zetten", "Hun tanden poetsen"], c: 0 }
  ];

  const elQ = document.getElementById("quiz-question");
  const elA = document.getElementById("quiz-answers");
  const elCount = document.getElementById("quiz-count");
  const elBar = document.getElementById("quiz-bar");
  const elFb = document.getElementById("quiz-feedback");
  const nextBtn = document.getElementById("quiz-next");
  let order, idx, score;

  const GOED = ["Goed zo! 🎉", "Helemaal goed! ⭐", "Knap hoor! 🍬", "Juist! De Sint knikt tevreden. 🎁"];
  const FOUT = ["Bijna! ", "Oeps! ", "Helaas! "];

  function start() {
    order = shuffle(QUESTIONS); idx = 0; score = 0;
    card.classList.remove("done");
    show();
  }

  function show() {
    const item = order[idx];
    elCount.textContent = `Vraag ${idx + 1} van ${order.length}`;
    elBar.style.width = (idx / order.length) * 100 + "%";
    elQ.textContent = item.q;
    elFb.textContent = ""; elFb.className = "quiz-feedback";
    nextBtn.style.visibility = "hidden";
    elA.innerHTML = "";
    shuffle(item.a.map((text, i) => ({ text, good: i === item.c }))).forEach((ans, i) => {
      const b = document.createElement("button");
      b.className = "quiz-answer";
      b.style.animationDelay = i * 0.07 + "s";
      b.textContent = ans.text;
      b.addEventListener("click", () => choose(b, ans.good, item));
      elA.appendChild(b);
    });
    card.classList.remove("swap"); void card.offsetWidth; card.classList.add("swap");
  }

  function choose(btn, good, item) {
    [...elA.children].forEach(b => {
      b.disabled = true;
      if (b.textContent === item.a[item.c]) b.classList.add("correct");
    });
    if (good) {
      score++;
      elFb.textContent = GOED[Math.floor(Math.random() * GOED.length)];
      elFb.classList.add("good");
    } else {
      btn.classList.add("wrong");
      elFb.textContent = FOUT[Math.floor(Math.random() * FOUT.length)] + "Het goede antwoord is: " + item.a[item.c] + ".";
      elFb.classList.add("bad");
    }
    nextBtn.textContent = idx === order.length - 1 ? "Bekijk je score →" : "Volgende vraag →";
    nextBtn.style.visibility = "visible";
  }

  function result() {
    elBar.style.width = "100%";
    card.classList.add("done");
    const total = order.length;
    const msg = score === total ? "Perfect! Jij bent een echte Sinterklaaskenner. 🏆"
      : score >= total * 0.7 ? "Heel goed! De Pieten zijn onder de indruk. ⭐"
      : score >= total * 0.4 ? "Netjes! Met een beetje oefenen weet je straks alles. 🍪"
      : "Goed geprobeerd! Probeer het nog een keer. 🎁";
    elCount.textContent = "Klaar!";
    elQ.textContent = `Je had ${score} van de ${total} vragen goed`;
    elA.innerHTML = "";
    elFb.textContent = msg; elFb.className = "quiz-feedback good";
    nextBtn.textContent = "↻ Speel opnieuw";
    nextBtn.style.visibility = "visible";
    if (score >= total * 0.7) confetti();
  }

  nextBtn.addEventListener("click", () => {
    if (card.classList.contains("done")) return start();
    idx++;
    idx < order.length ? show() : result();
  });

  start();
})();
