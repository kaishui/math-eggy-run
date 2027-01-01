"use strict";
/* ============================================================
 * 数学蛋仔大冒险 - 游戏主逻辑
 * ============================================================ */

/* ---------- 皮肤 ---------- */
const SKINS = [
  { id: "yolk",   name: "小蛋黄", color: "#FFD84D", dark: "#F0B429", price: 0 },
  { id: "pink",   name: "草莓蛋", color: "#FF8FB1", dark: "#E56A95", price: 30 },
  { id: "blue",   name: "蓝莓蛋", color: "#7EC8FF", dark: "#4C9EE8", price: 30 },
  { id: "green",  name: "抹茶蛋", color: "#9BE7A4", dark: "#5FBF70", price: 50 },
  { id: "purple", name: "香芋蛋", color: "#C6A6F2", dark: "#9B7BE0", price: 50 },
  { id: "gold",   name: "黄金蛋王", color: "#FFB020", dark: "#E8960C", price: 120, crown: true }
];

/* ---------- 存档 ---------- */
const SAVE_KEY = "gzMathEggySave.v1";
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && s.stars && s.skins) return s;
  } catch (e) { /* ignore */ }
  return { coins: 0, stars: {}, skins: ["yolk"], skin: "yolk", sound: true };
}
let save = loadSave();
function persist() { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }
function totalStars() { return Object.values(save.stars).reduce((s, v) => s + v, 0); }

function isUnlocked(i) {
  if (i === 0) return true;
  return (save.stars[i - 1] || 0) > 0;
}

/* ---------- 音效（WebAudio 合成，无外部资源） ---------- */
let AC = null;
function ensureAC() {
  if (!AC) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) AC = new Ctx();
  }
  if (AC && AC.state === "suspended") AC.resume();
}
function tone(freq, dur, delay, type, vol) {
  if (!AC || !save.sound) return;
  const t0 = AC.currentTime + (delay || 0);
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type || "sine";
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(vol || 0.15, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(AC.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
const sfx = {
  click()   { tone(600, 0.08, 0, "square", 0.08); },
  correct() { tone(523, 0.12, 0); tone(659, 0.12, 0.09); tone(784, 0.18, 0.18); },
  wrong()   { tone(180, 0.25, 0, "sawtooth", 0.12); tone(140, 0.3, 0.12, "sawtooth", 0.1); },
  star()    { tone(880, 0.12, 0); tone(1100, 0.15, 0.1); },
  coin()    { tone(988, 0.07, 0, "square", 0.06); tone(1319, 0.1, 0.06, "square", 0.06); },
  win()     { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, i * 0.14)); },
  lose()    { tone(392, 0.2, 0); tone(330, 0.2, 0.15); tone(262, 0.35, 0.3); }
};

/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const screens = ["screen-home", "screen-map", "screen-shop", "screen-intro", "screen-play", "screen-result"];
function showScreen(id) {
  screens.forEach(s => $(s).style.display = (s === id ? "flex" : "none"));
}

function skinOf(id) { return SKINS.find(s => s.id === id) || SKINS[0]; }

/* ---------- 主页 ---------- */
function renderHome() {
  $("home-coin").textContent = save.coins;
  $("home-stars").textContent = totalStars() + " / " + (LEVELS.length * 3);
  const sk = skinOf(save.skin);
  drawEggPreview($("home-egg"), sk);
}
function drawEggPreview(canvas, sk) {
  const c = canvas.getContext("2d");
  c.clearRect(0, 0, canvas.width, canvas.height);
  drawEggShape(c, canvas.width / 2, canvas.height / 2 + 8, 1.5, 0, sk, false);
}

/* ---------- 关卡地图 ---------- */
function renderMap() {
  const wrap = $("map-grid");
  wrap.innerHTML = "";
  LEVELS.forEach((lv, i) => {
    const unlocked = isUnlocked(i);
    const st = save.stars[i] || 0;
    const card = document.createElement("button");
    card.className = "level-card" + (unlocked ? "" : " locked");
    card.innerHTML =
      '<div class="lv-num">' + (unlocked ? (i + 1) : "🔒") + '</div>' +
      '<div class="lv-name">' + lv.name + '</div>' +
      '<div class="lv-topic">' + lv.topic + '</div>' +
      '<div class="lv-stars">' + (unlocked ? "★".repeat(st) + "☆".repeat(3 - st) : "★★★") + '</div>' +
      '<div class="lv-grade">' + lv.grade + '</div>';
    if (unlocked) card.onclick = () => { sfx.click(); openIntro(i); };
    wrap.appendChild(card);
  });
  $("map-coin").textContent = save.coins;
}

/* ---------- 商店 ---------- */
function renderShop() {
  const wrap = $("shop-grid");
  wrap.innerHTML = "";
  SKINS.forEach(sk => {
    const owned = save.skins.includes(sk.id);
    const equipped = save.skin === sk.id;
    const card = document.createElement("div");
    card.className = "skin-card";
    const cv = document.createElement("canvas");
    cv.width = 90; cv.height = 90;
    card.appendChild(cv);
    drawEggPreview(cv, sk);
    const info = document.createElement("div");
    info.className = "skin-info";
    info.innerHTML = '<div class="skin-name">' + sk.name + '</div>';
    const btn = document.createElement("button");
    btn.className = "btn small";
    if (equipped) { btn.textContent = "✓ 使用中"; btn.disabled = true; btn.classList.add("ghost"); }
    else if (owned) { btn.textContent = "装备"; btn.onclick = () => { save.skin = sk.id; persist(); sfx.click(); renderShop(); renderHome(); }; }
    else {
      btn.textContent = sk.price + " 金币";
      btn.disabled = save.coins < sk.price;
      btn.onclick = () => {
        if (save.coins < sk.price) return;
        save.coins -= sk.price;
        save.skins.push(sk.id);
        save.skin = sk.id;
        persist(); sfx.coin(); renderShop(); renderHome();
        updateCoinLabels();
      };
    }
    card.appendChild(info);
    card.appendChild(btn);
    wrap.appendChild(card);
  });
}
function updateCoinLabels() {
  if ($("map-coin")) $("map-coin").textContent = save.coins;
  if ($("home-coin")) $("home-coin").textContent = save.coins;
}

/* ---------- 关卡介绍 ---------- */
let currentLevel = 0;
function openIntro(i) {
  currentLevel = i;
  const lv = LEVELS[i];
  $("intro-title").textContent = "第 " + (i + 1) + " 关 · " + lv.name;
  $("intro-topic").textContent = lv.grade + " · " + lv.topic;
  $("intro-tip").textContent = lv.tip;
  showScreen("screen-intro");
}
$("btn-start-level").onclick = () => { sfx.click(); startLevel(currentLevel); };

/* ---------- 游戏进行中 ---------- */
const canvas = $("game-canvas");
const ctx = canvas.getContext("2d");
const W = 800, H = 450;
const GROUND_Y = 380;
const BUBBLE_X = [470, 615, 745];
const RUN_TIME = 8.5;      // 每题作答时间（秒）
const ANIM_TIME = 1.0;     // 答题动画时长（秒）

let P = null; // 当前对局

function startLevel(i) {
  ensureAC();
  P = {
    idx: i,
    questions: buildQuestions(i),
    qi: 0,
    hearts: 3,
    correctCount: 0,
    firstClear: (save.stars[i] || 0) === 0,
    coinsEarned: 0,
    phase: "run",
    t: 0,
    picked: -1,
    combo: 0,
    wasCorrect: false,
    particles: [],
    floats: [],
    bgOffset: 0,
    over: false
  };
  updateHUD();
  renderQuestion();
  showScreen("screen-play");
  lastT = performance.now();
  if (!rafOn) { rafOn = true; requestAnimationFrame(loop); }
}

function updateHUD() {
  $("hud-hearts").textContent = "❤️".repeat(P.hearts) + "🤍".repeat(3 - P.hearts);
  $("hud-progress").textContent = "第 " + (P.qi + 1) + " / " + P.questions.length + " 题";
  $("hud-coins").textContent = save.coins + P.coinsEarned;
  $("hud-combo").textContent = P.combo > 1 ? "🔥 连对 " + P.combo + " 题" : "";
}

function renderQuestion() {
  const q = P.questions[P.qi].q;
  $("hud-question").innerHTML = (typeof q === "string") ? q : q.html;
}

/* ---------- 主循环 ---------- */
let lastT = 0, rafOn = false;
function loop(now) {
  if (!P || $("screen-play").style.display === "none") { rafOn = false; return; }
  const dt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;
  update(dt);
  draw(now / 1000);
  requestAnimationFrame(loop);
}

function update(dt) {
  P.bgOffset += dt * 60;
  P.particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt; });
  P.particles = P.particles.filter(p => p.life > 0);
  P.floats.forEach(f => { f.y -= 30 * dt; f.life -= dt; });
  P.floats = P.floats.filter(f => f.life > 0);

  if (P.phase === "run") {
    P.t += dt;
    // 进度条
    $("timer-bar").style.width = Math.max(0, (1 - P.t / RUN_TIME)) * 100 + "%";
    if (P.t >= RUN_TIME) { answer(-1); } // 超时算答错
  } else if (P.phase === "anim") {
    P.t += dt;
    if (P.t >= ANIM_TIME) nextQuestion();
  }
}

function eggX() {
  if (P.phase === "run") {
    const k = Math.min(P.t / RUN_TIME, 1);
    return 90 + k * 330;
  }
  return 420; // 答题动画期间停在泡泡门前
}
function eggJump() {
  if (P.phase !== "anim" || !P.wasCorrect) return 0;
  const k = Math.min(P.t / ANIM_TIME, 1);
  return Math.sin(k * Math.PI) * 60;
}
function eggWobble(now) {
  if (P.phase === "anim" && !P.wasCorrect) return Math.sin(now * 40) * 0.25;
  return Math.sin(now * 3) * 0.05;
}

/* ---------- 绘制 ---------- */
function draw(now) {
  // 天空
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#aee3ff");
  sky.addColorStop(1, "#e8f7ff");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // 云（视差）
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 220 + 40 - P.bgOffset * 0.4) % (W + 220) + W + 220) % (W + 220) - 110;
    const cy = 40 + (i % 3) * 45;
    drawCloud(cx, cy, 1 + (i % 2) * 0.4);
  }

  // 远山
  ctx.fillStyle = "#bfe6c8";
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= W; x += 80) {
    ctx.lineTo(x, GROUND_Y - 40 - Math.abs(Math.sin((x + P.bgOffset * 0.15) / 130)) * 55);
  }
  ctx.lineTo(W, GROUND_Y); ctx.closePath(); ctx.fill();

  // 地面
  ctx.fillStyle = "#8fd07a";
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 22]);
  ctx.lineDashOffset = -P.bgOffset * 1.2;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y + 28); ctx.lineTo(W, GROUND_Y + 28);
  ctx.stroke();
  ctx.setLineDash([]);

  // 终点旗帜
  const fx = 760, fw = Math.sin(now * 5) * 4;
  ctx.strokeStyle = "#5c6b73"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(fx, GROUND_Y); ctx.lineTo(fx, GROUND_Y - 80); ctx.stroke();
  ctx.fillStyle = "#ff5f5f";
  ctx.beginPath();
  ctx.moveTo(fx, GROUND_Y - 80); ctx.lineTo(fx + 40 + fw, GROUND_Y - 66); ctx.lineTo(fx, GROUND_Y - 52);
  ctx.closePath(); ctx.fill();

  // 答案泡泡
  if (P.phase === "run" || P.phase === "anim") {
    const q = P.questions[P.qi];
    BUBBLE_X.forEach((bx, i) => {
      const by = 235 + Math.sin(now * 2.2 + i * 1.4) * 10;
      const selected = P.picked === i;
      const reveal = P.phase === "anim" && P.picked >= 0;
      const isRight = i === q.c;
      if (reveal && !isRight && !(P.picked === i)) ctx.globalAlpha = 0.45;
      drawBubble(bx, by, q.a[i], selected, reveal && (P.picked === i ? P.wasCorrect : isRight));
      ctx.globalAlpha = 1;
    });
  }

  // 蛋仔
  const sk = skinOf(save.skin);
  drawEggShape(ctx, eggX(), GROUND_Y - 34 - eggJump(), 1.05, eggWobble(now), sk,
    P.phase === "anim" && !P.wasCorrect);

  // 粒子
  P.particles.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  // 飘字
  P.floats.forEach(f => {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.8));
    ctx.font = "bold 26px PingFang SC, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  });
  ctx.globalAlpha = 1;
}

function drawCloud(x, y, s) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.arc(24, -8, 18, 0, Math.PI * 2);
  ctx.arc(46, 2, 20, 0, Math.PI * 2);
  ctx.arc(22, 10, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBubble(x, y, text, selected, highlight) {
  const r = 48;
  ctx.save();
  // 外圈高亮
  if (highlight) {
    ctx.strokeStyle = "#ffd93b";
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(x, y, r + 8, 0, Math.PI * 2); ctx.stroke();
  }
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.2, x, y, r);
  if (highlight) { g.addColorStop(0, "#fff6c9"); g.addColorStop(1, "#ffd93b"); }
  else if (selected) { g.addColorStop(0, "#e7f4ff"); g.addColorStop(1, "#8ec9ff"); }
  else { g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#d7ecff"); }
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#3d5a80";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  // 序号
  ctx.fillStyle = "rgba(61,90,128,0.55)";
  ctx.beginPath(); ctx.arc(x - r + 14, y - r + 14, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(String(BUBBLE_X.indexOf(x) + 1), x - r + 14, y - r + 15);
  // 答案文字
  ctx.fillStyle = "#1d3557";
  const label = String(text);
  ctx.font = "bold " + (label.length > 4 ? 17 : 22) + "px PingFang SC, sans-serif";
  ctx.fillText(label, x, y + 1);
  ctx.restore();
}

function drawEggShape(c, x, y, s, wobble, sk, dizzy) {
  c.save();
  c.translate(x, y);
  c.rotate(wobble);
  c.scale(s, s);
  // 影子
  c.fillStyle = "rgba(0,0,0,0.12)";
  c.beginPath(); c.ellipse(0, 30, 30, 8, 0, 0, Math.PI * 2); c.fill();
  // 身体
  const g = c.createRadialGradient(-8, -14, 6, 0, 0, 34);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.25, sk.color);
  g.addColorStop(1, sk.dark);
  c.fillStyle = g;
  c.beginPath(); c.ellipse(0, 0, 27, 33, 0, 0, Math.PI * 2); c.fill();
  // 高光
  c.fillStyle = "rgba(255,255,255,0.55)";
  c.beginPath(); c.ellipse(-10, -14, 9, 13, -0.4, 0, Math.PI * 2); c.fill();
  // 王冠（黄金蛋王）
  if (sk.crown) {
    c.fillStyle = "#f9d976";
    c.beginPath();
    c.moveTo(-12, -30); c.lineTo(-6, -42); c.lineTo(0, -32); c.lineTo(6, -42); c.lineTo(12, -30);
    c.closePath(); c.fill();
  }
  // 表情
  if (dizzy) {
    c.strokeStyle = "#333"; c.lineWidth = 2.4;
    [[-10, -4], [8, -4]].forEach(([ex, ey]) => {
      c.beginPath(); c.moveTo(ex - 5, ey - 5); c.lineTo(ex + 5, ey + 3);
      c.moveTo(ex + 5, ey - 5); c.lineTo(ex - 5, ey + 3); c.stroke();
    });
    c.strokeStyle = "#333";
    c.beginPath(); c.arc(0, 12, 5, Math.PI, 0); c.stroke(); // 嘴巴扁
  } else {
    c.fillStyle = "#333";
    c.beginPath(); c.arc(-9, -4, 3.6, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(9, -4, 3.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = "rgba(255,120,120,0.5)";
    c.beginPath(); c.ellipse(-15, 4, 5, 3, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(15, 4, 5, 3, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#333"; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 4, 6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); // 微笑
  }
  // 小脚
  c.fillStyle = sk.dark;
  c.beginPath(); c.ellipse(-9, 32, 7, 4, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(9, 32, 7, 4, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}

/* ---------- 答题 ---------- */
canvas.addEventListener("pointerdown", e => {
  ensureAC();
  if (!P || P.phase !== "run") return;
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width);
  const my = (e.clientY - rect.top) * (H / rect.height);
  BUBBLE_X.forEach((bx, i) => {
    const by = 235;
    if (Math.hypot(mx - bx, my - by) <= 52) answer(i);
  });
});
document.addEventListener("keydown", e => {
  if (!P || $("screen-play").style.display === "none") return;
  if (["1", "2", "3"].includes(e.key) && P.phase === "run") answer(Number(e.key) - 1);
});

function spawnConfetti(x, y) {
  const colors = ["#ff5f5f", "#ffd93b", "#6bcB77", "#4d96ff", "#c6a6f2"];
  for (let i = 0; i < 22; i++) {
    P.particles.push({
      x: x, y: y,
      vx: (Math.random() - 0.5) * 320,
      vy: -Math.random() * 300 - 60,
      r: 3 + Math.random() * 4,
      color: pick(colors),
      life: 0.9 + Math.random() * 0.4, maxLife: 1.2
    });
  }
}
function spawnFloat(text, color, x, y) {
  P.floats.push({ text: text, color: color, x: x, y: y, life: 1.1 });
}

function answer(i) {
  if (P.phase !== "run") return;
  const q = P.questions[P.qi];
  P.picked = i;
  P.wasCorrect = i === q.c;
  P.phase = "anim";
  P.t = 0;
  if (P.wasCorrect) {
    P.correctCount++;
    P.combo++;
    P.coinsEarned += 2;
    spawnConfetti(BUBBLE_X[i], 235);
    spawnFloat("答对啦！+2 金币", "#f0a92e", BUBBLE_X[i], 160);
    sfx.correct(); sfx.coin();
  } else {
    P.combo = 0;
    P.hearts--;
    if (i === -1) spawnFloat("时间到啦！", "#e35d5d", 420, 160);
    else spawnFloat("再想一想～", "#e35d5d", BUBBLE_X[i], 160);
    sfx.wrong();
  }
  updateHUD();
}

function nextQuestion() {
  P.qi++;
  if (P.hearts <= 0 || P.qi >= P.questions.length) { endLevel(); return; }
  P.phase = "run";
  P.t = 0;
  P.picked = -1;
  $("timer-bar").style.width = "100%";
  renderQuestion();
  updateHUD();
}

/* ---------- 结算 ---------- */
function endLevel() {
  const fail = P.hearts <= 0;
  const wrongs = P.questions.length - P.correctCount;
  const stars = fail ? 0 : (wrongs === 0 ? 3 : wrongs === 1 ? 2 : 1);
  const bonus = (stars > 0 && P.firstClear) ? stars * 5 : 0;
  save.coins += P.coinsEarned + bonus;
  if (stars > (save.stars[P.idx] || 0)) save.stars[P.idx] = stars;
  persist();

  $("result-title").textContent = fail ? "哎呀，被抓住啦！" : "闯关成功！";
  $("result-level").textContent = "第 " + (P.idx + 1) + " 关 · " + LEVELS[P.idx].name;
  $("result-stars").innerHTML = "★".repeat(stars) + '<span class="dim">' + "★".repeat(3 - stars) + "</span>";
  $("result-detail").textContent =
    "答对 " + P.correctCount + " / " + P.questions.length + " 题 · 答题金币 +" + P.coinsEarned +
    (bonus > 0 ? " · 首通奖励 +" + bonus : "");
  const hasNext = P.idx + 1 < LEVELS.length;
  $("btn-next").style.display = (!fail && hasNext) ? "inline-block" : "none";
  showScreen("screen-result");
  if (fail) sfx.lose(); else { sfx.win(); }
  if (stars === 3) setTimeout(() => sfx.star(), 450);
  P = null;
  renderHome(); renderMap();
}

/* ---------- 事件绑定 ---------- */
$("btn-home-start").onclick = () => { ensureAC(); sfx.click(); renderMap(); showScreen("screen-map"); };
$("btn-home-shop").onclick = () => { ensureAC(); sfx.click(); renderShop(); showScreen("screen-shop"); };
$("btn-map-back").onclick = () => { sfx.click(); renderHome(); showScreen("screen-home"); };
$("btn-shop-back").onclick = () => { sfx.click(); renderHome(); showScreen("screen-home"); };
$("btn-intro-back").onclick = () => { sfx.click(); renderMap(); showScreen("screen-map"); };
$("btn-retry").onclick = () => { sfx.click(); startLevel(currentLevel); };
$("btn-next").onclick = () => { sfx.click(); openIntro(Math.min(currentLevel + 1, LEVELS.length - 1)); };
$("btn-back-map").onclick = () => { sfx.click(); renderMap(); showScreen("screen-map"); };
$("btn-mute").onclick = () => {
  save.sound = !save.sound; persist();
  $("btn-mute").textContent = save.sound ? "🔊" : "🔇";
};
$("btn-reset").onclick = () => {
  if (confirm("确定要清空所有进度（星星、金币、皮肤）吗？")) {
    save = loadSave();
    save = { coins: 0, stars: {}, skins: ["yolk"], skin: "yolk", sound: save.sound };
    persist();
    renderHome(); renderMap(); renderShop();
  }
};

/* ---------- 初始化 ---------- */
$("btn-mute").textContent = save.sound ? "🔊" : "🔇";
renderHome();
showScreen("screen-home");
