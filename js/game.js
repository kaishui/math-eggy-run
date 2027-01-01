"use strict";
/* ============================================================
 * 数学蛋仔大冒险 · 王者峡谷版 - 游戏主逻辑
 * 英雄皮肤 / 段位系统 / 推塔闯关 / BOSS战 / 连杀播报
 * ============================================================ */

/* ---------- 英雄（皮肤）---------- */
const HEROES = [
  { id: "knight",  name: "圣光骑士", title: "峡谷新手 · 免费", color: "#FFD84D", dark: "#F0B429", price: 0,
    skill: "shield", skillName: "圣盾", skillDesc: "被动：每局自动获得一层圣盾，抵挡一次答错" },
  { id: "gunner",  name: "机关少年", title: "机关枪械师", color: "#7EC8FF", dark: "#4C9EE8", price: 40,
    skill: "remove", skillName: "火力压制", skillDesc: "主动：移除一个错误答案（每局可用 2 次）" },
  { id: "mage",    name: "月光法师", title: "冰月咏唱者", color: "#C6A6F2", dark: "#9B7BE0", price: 40,
    skill: "time",   skillName: "时间静止", skillDesc: "主动：本题作答时间 +6 秒（每局可用 2 次）" },
  { id: "assassin", name: "暗夜刺客", title: "峡谷影刃", color: "#8f9bb3", dark: "#55617a", price: 80,
    skill: "remove2", skillName: "绝影无踪", skillDesc: "主动：移除两个错误答案，只剩二选一（每局 2 次）" },
  { id: "swordsman", name: "青莲剑仙", title: "一剑霜寒", color: "#dff3ff", dark: "#7fb6e0", price: 120,
    skill: "gold",   skillName: "剑气纵横", skillDesc: "主动：本题答对金币 ×3（每局可用 2 次）" },
  { id: "king",    name: "王者之心", title: "峡谷最强王者", color: "#FF6B4A", dark: "#D64524", price: 200,
    skill: "all",    skillName: "王者降临", skillDesc: "主动：本题时间 +4 秒且金币 ×2（每局可用 2 次）" }
];

const SKINS = HEROES; // 兼容旧调用
function skinOf(id) { return HEROES.find(h => h.id === id) || HEROES[0]; }

/* ---------- 段位 ---------- */
const RANKS = [
  { name: "倔强青铜", min: 0,  icon: "🥉", color: "#b07a3c" },
  { name: "秩序白银", min: 6,  icon: "🥈", color: "#8a97a5" },
  { name: "荣耀黄金", min: 12, icon: "🥇", color: "#d8a013" },
  { name: "尊贵铂金", min: 18, icon: "💠", color: "#3fb9a8" },
  { name: "永恒钻石", min: 24, icon: "💎", color: "#3f7bd9" },
  { name: "至尊星耀", min: 30, icon: "🔷", color: "#7a5cd9" },
  { name: "最强王者", min: 36, icon: "👑", color: "#d64524" }
];
function rankOf(total) {
  let r = RANKS[0];
  for (const x of RANKS) if (total >= x.min) r = x;
  return r;
}

/* ---------- 存档 ---------- */
const SAVE_KEY = "gzMathEggySave.v1";
const HERO_IDS = HEROES.map(h => h.id);
function loadSave() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { /* ignore */ }
  if (!s || !s.stars || !s.skins) s = { coins: 0, stars: {}, skins: ["knight"], skin: "knight", sound: true };
  s.stars = s.stars || {};
  s.coins = s.coins || 0;
  s.skins = (s.skins || []).filter(id => HERO_IDS.includes(id));
  if (!s.skins.length) s.skins = ["knight"];
  if (!HERO_IDS.includes(s.skin)) s.skin = s.skins.includes("knight") ? "knight" : s.skins[0];
  if (typeof s.sound !== "boolean") s.sound = true;
  return s;
}
let save = loadSave();
function persist() { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }
function totalStars() { return Object.values(save.stars).reduce((s, v) => s + v, 0); }
function isUnlocked(i) {
  if (i === 0) return true;
  return (save.stars[i - 1] || 0) > 0;
}

/* ---------- 音效（WebAudio 合成） ---------- */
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
  skill()   { tone(440, 0.1, 0, "triangle", 0.12); tone(880, 0.15, 0.08, "triangle", 0.12); tone(1174, 0.2, 0.16, "triangle", 0.1); },
  kill()    { tone(659, 0.1, 0, "square", 0.1); tone(880, 0.12, 0.08, "square", 0.1); },
  win()     { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, i * 0.14)); },
  lose()    { tone(392, 0.2, 0); tone(330, 0.2, 0.15); tone(262, 0.35, 0.3); }
};

/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const screens = ["screen-home", "screen-map", "screen-shop", "screen-intro", "screen-play", "screen-result"];
function showScreen(id) {
  screens.forEach(s => $(s).style.display = (s === id ? "flex" : "none"));
}

function drawHeroPreview(canvas, sk) {
  const c = canvas.getContext("2d");
  c.clearRect(0, 0, canvas.width, canvas.height);
  drawHeroShape(c, canvas.width / 2, canvas.height / 2 + 6, 1.35, 0, sk, false, performance.now() / 1000);
}

/* ---------- 主页 ---------- */
function renderHome() {
  $("home-coin").textContent = save.coins;
  $("home-stars").textContent = totalStars() + " / " + (LEVELS.length * 3);
  const rk = rankOf(totalStars());
  const rankEl = $("home-rank");
  rankEl.textContent = rk.icon + " " + rk.name;
  rankEl.style.color = rk.color;
  drawHeroPreview($("home-hero"), skinOf(save.skin));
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
      '<div class="lv-boss">👹 BOSS：' + lv.boss + '</div>' +
      '<div class="lv-stars">' + (unlocked ? "★".repeat(st) + "☆".repeat(3 - st) : "★★★") + '</div>' +
      '<div class="lv-grade">' + lv.grade + '</div>';
    if (unlocked) card.onclick = () => { sfx.click(); openIntro(i); };
    wrap.appendChild(card);
  });
  $("map-coin").textContent = save.coins;
}

/* ---------- 英雄商店 ---------- */
function renderShop() {
  const wrap = $("shop-grid");
  wrap.innerHTML = "";
  HEROES.forEach(h => {
    const owned = save.skins.includes(h.id);
    const equipped = save.skin === h.id;
    const card = document.createElement("div");
    card.className = "skin-card";
    const cv = document.createElement("canvas");
    cv.width = 90; cv.height = 90;
    card.appendChild(cv);
    drawHeroPreview(cv, h);
    const info = document.createElement("div");
    info.className = "skin-info";
    info.innerHTML = '<div class="skin-name">' + h.name + '</div>' +
      '<div class="skin-skill">⚡ ' + h.skillName + '</div>';
    const btn = document.createElement("button");
    btn.className = "btn small";
    if (equipped) { btn.textContent = "✓ 使用中"; btn.disabled = true; btn.classList.add("ghost"); }
    else if (owned) { btn.textContent = "选用"; btn.onclick = () => { save.skin = h.id; persist(); sfx.click(); renderShop(); renderHome(); renderIntroHeroIfVisible(); }; }
    else {
      btn.textContent = h.price + " 金币";
      btn.disabled = save.coins < h.price;
      btn.onclick = () => {
        if (save.coins < h.price) return;
        save.coins -= h.price;
        save.skins.push(h.id);
        save.skin = h.id;
        persist(); sfx.coin();
        renderShop(); renderHome();
        updateCoinLabels();
      };
    }
    card.appendChild(info);
    card.appendChild(btn);
    wrap.appendChild(card);
  });
  updateCoinLabels();
}
function updateCoinLabels() {
  ["map-coin", "home-coin", "shop-coin"].forEach(id => {
    const el = $(id); if (el) el.textContent = save.coins;
  });
}
function renderIntroHeroIfVisible() {
  if ($("screen-intro").style.display === "flex") renderIntroHero();
}

/* ---------- 关卡介绍 + 英雄选择 ---------- */
let currentLevel = 0;
function openIntro(i) {
  currentLevel = i;
  const lv = LEVELS[i];
  $("intro-title").textContent = "第 " + (i + 1) + " 关 · " + lv.name;
  $("intro-topic").textContent = lv.grade + " · " + lv.topic;
  $("intro-boss").textContent = "👹 敌方 BOSS：" + lv.boss + "（最后一题限时 BOSS 战！）";
  $("intro-tip").textContent = lv.tip;
  renderIntroHero();
  showScreen("screen-intro");
}
function renderIntroHero() {
  const h = skinOf(save.skin);
  drawHeroPreview($("intro-hero-canvas"), h);
  $("intro-hero-name").textContent = h.name;
  $("intro-hero-title").textContent = h.title;
  $("intro-hero-skill").innerHTML = "⚡ <b>" + h.skillName + "</b>：" + h.skillDesc;
  const list = $("intro-hero-list");
  list.innerHTML = "";
  save.skins.forEach(id => {
    const hh = skinOf(id);
    const b = document.createElement("button");
    b.className = "hero-chip" + (id === save.skin ? " active" : "");
    b.textContent = hh.name;
    b.onclick = () => { save.skin = id; persist(); sfx.click(); renderIntroHero(); };
    list.appendChild(b);
  });
}
$("btn-start-level").onclick = () => { sfx.click(); startLevel(currentLevel); };

/* ---------- 游戏进行中 ---------- */
const canvas = $("game-canvas");
const ctx = canvas.getContext("2d");
const W = 800, H = 450;
const GROUND_Y = 380;
const BUBBLE_X = [470, 615, 745];
const RUN_TIME = 8.5;
const BOSS_TIME = 6;
const ANIM_TIME = 1.0;
const KILL_TEXTS = { 1: "First Blood!", 2: "Double Kill!", 3: "Triple Kill!", 4: "Quadra Kill!", 5: "Penta Kill!" };

let P = null;

function startLevel(i) {
  ensureAC();
  const hero = skinOf(save.skin);
  P = {
    idx: i,
    hero: hero,
    questions: buildQuestions(i),
    qi: 0,
    hearts: 3,
    correctCount: 0,
    towersDown: 0,
    combo: 0,
    firstClear: (save.stars[i] || 0) === 0,
    coinsEarned: 0,
    phase: "run",
    t: 0,
    timeLimit: RUN_TIME,
    picked: -1,
    wasCorrect: false,
    skillUses: 2,
    goldBuff: 1,
    shield: hero.skill === "shield",
    particles: [],
    floats: [],
    banner: null,
    bgOffset: 0
  };
  updateHUD();
  renderQuestion();
  showScreen("screen-play");
  lastT = performance.now();
  if (!rafOn) { rafOn = true; requestAnimationFrame(loop); }
}

function isBossQ() { return P.qi === P.questions.length - 1; }

function updateHUD() {
  $("hud-hearts").innerHTML =
    (P.shield && P.hero.skill === "shield" ? "🛡" : "") + "❤️".repeat(P.hearts) + "🤍".repeat(Math.max(0, 3 - P.hearts));
  $("hud-progress").textContent = "🏰 推塔 " + P.towersDown + " / " + P.questions.length +
    (isBossQ() && P.phase === "run" ? " · ⚔️ BOSS 战" : "");
  $("hud-combo").textContent = P.combo > 1 ? "🔥 连杀 ×" + P.combo : "";
  $("hud-coins").textContent = "🪙 " + (save.coins + P.coinsEarned);
  const hero = P.hero;
  const btn = $("hud-skill");
  if (hero.skill === "shield") {
    btn.textContent = "🛡 " + hero.skillName + (P.shield ? " 就绪" : " 已破");
    btn.disabled = true;
  } else {
    btn.textContent = "⚡ " + hero.skillName + " ×" + P.skillUses;
    btn.disabled = P.skillUses <= 0 || P.phase !== "run";
  }
}

function renderQuestion() {
  const q = P.questions[P.qi];
  P.timeLimit = isBossQ() ? BOSS_TIME : RUN_TIME;
  const qHtml = (typeof q.q === "string") ? q.q : q.q.html;
  $("hud-question").innerHTML =
    (isBossQ() ? '<div class="boss-tag">⚔️ BOSS 战 · 限时 ' + BOSS_TIME + ' 秒！</div>' : "") + qHtml;
  $("timer-bar").classList.toggle("boss", isBossQ());
  $("timer-bar").style.width = "100%";
}

/* ---------- 主循环 ---------- */
let lastT = 0, rafOn = false;
function loop(now) {
  if (!P || $("screen-play").style.display === "none") { rafOn = false; return; }
  const dt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;
  update(dt, now / 1000);
  draw(now / 1000);
  requestAnimationFrame(loop);
}

function update(dt, now) {
  P.bgOffset += dt * 60;
  P.particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt; });
  P.particles = P.particles.filter(p => p.life > 0);
  P.floats.forEach(f => { f.y -= 30 * dt; f.life -= dt; });
  P.floats = P.floats.filter(f => f.life > 0);
  if (P.banner) { P.banner.life -= dt; if (P.banner.life <= 0) P.banner = null; }

  if (P.phase === "run") {
    P.t += dt;
    $("timer-bar").style.width = Math.max(0, (1 - P.t / P.timeLimit)) * 100 + "%";
    if (P.t >= P.timeLimit) answer(-1);
  } else if (P.phase === "anim") {
    P.t += dt;
    if (P.t >= ANIM_TIME) nextQuestion();
  }
}

function eggX() {
  if (P.phase === "run") {
    const k = Math.min(P.t / P.timeLimit, 1);
    return 90 + k * 300;
  }
  return 390;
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
  // 峡谷夜空
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#1b2a4a");
  sky.addColorStop(0.55, "#2e4a6b");
  sky.addColorStop(1, "#3a6b52");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // 星星与月亮
  ctx.fillStyle = "rgba(255,255,220,0.8)";
  for (let i = 0; i < 26; i++) {
    const sx = (i * 137 + 30) % W, sy = (i * 61 + 12) % 160;
    const tw = 1 + Math.sin(now * 3 + i) * 0.7;
    ctx.fillRect(sx, sy, tw, tw);
  }
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath(); ctx.arc(720, 60, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2e4a6b";
  ctx.beginPath(); ctx.arc(710, 52, 24, 0, Math.PI * 2); ctx.fill();

  // 远山
  ctx.fillStyle = "#26402f";
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= W; x += 80) {
    ctx.lineTo(x, GROUND_Y - 40 - Math.abs(Math.sin((x + P.bgOffset * 0.15) / 130)) * 60);
  }
  ctx.lineTo(W, GROUND_Y); ctx.closePath(); ctx.fill();

  // 峡谷地面
  ctx.fillStyle = "#3f7a4e";
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.strokeStyle = "rgba(255, 230, 150, 0.35)";
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 22]);
  ctx.lineDashOffset = -P.bgOffset * 1.2;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y + 28); ctx.lineTo(W, GROUND_Y + 28);
  ctx.stroke();
  ctx.setLineDash([]);

  drawLaneMap();

  // 敌方防御塔 / BOSS
  if (isBossQ()) drawBoss(700, GROUND_Y, now);
  else drawTower(700, GROUND_Y, P.questions.length - 1 - P.qi, now);

  // 我方水晶（起点小旗）
  ctx.strokeStyle = "#c9d6e8"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(30, GROUND_Y); ctx.lineTo(30, GROUND_Y - 55); ctx.stroke();
  ctx.fillStyle = "#3fb9ff";
  ctx.beginPath();
  ctx.moveTo(30, GROUND_Y - 55); ctx.lineTo(62, GROUND_Y - 44); ctx.lineTo(30, GROUND_Y - 33);
  ctx.closePath(); ctx.fill();

  // 答案泡泡
  if (P.phase === "run" || P.phase === "anim") {
    const q = P.questions[P.qi];
    q.disabled = q.disabled || [false, false, false];
    BUBBLE_X.forEach((bx, i) => {
      const by = 235 + Math.sin(now * 2.2 + i * 1.4) * 10;
      const selected = P.picked === i;
      const reveal = P.phase === "anim" && P.picked >= 0;
      const isRight = i === q.c;
      if (q.disabled[i] && !(reveal && isRight)) { drawDisabledBubble(bx, by, q.a[i]); return; }
      if (reveal && !isRight && !(P.picked === i)) ctx.globalAlpha = 0.45;
      drawBubble(bx, by, q.a[i], selected, reveal && (P.picked === i ? P.wasCorrect : isRight));
      ctx.globalAlpha = 1;
    });
  }

  // 英雄
  drawHeroShape(ctx, eggX(), GROUND_Y - 34 - eggJump(), 1.05, eggWobble(now), P.hero,
    P.phase === "anim" && !P.wasCorrect, now);

  // 圣盾特效
  if (P.shield && P.hero.skill === "shield") {
    ctx.strokeStyle = "rgba(120, 200, 255, 0.7)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(eggX(), GROUND_Y - 34 - eggJump(), 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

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

  // 连杀播报横幅
  if (P.banner) {
    const k = 1 - P.banner.life / P.banner.maxLife;
    const scale = k < 0.2 ? 0.5 + (k / 0.2) * 0.6 : 1.1 - (k - 0.2) * 0.1;
    ctx.save();
    ctx.translate(W / 2, 96);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.min(1, P.banner.life / 0.5);
    ctx.font = "bold 44px PingFang SC, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 8;
    ctx.strokeStyle = "rgba(40, 20, 0, 0.85)";
    ctx.strokeText(P.banner.text, 0, 0);
    const g = ctx.createLinearGradient(0, -30, 0, 10);
    g.addColorStop(0, "#ffe9a8"); g.addColorStop(1, "#ffb02e");
    ctx.fillStyle = g;
    ctx.fillText(P.banner.text, 0, 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

/* 顶部推塔进度 */
function drawLaneMap() {
  const y = 26, x0 = 40, gap = 66;
  for (let i = 0; i <= P.questions.length; i++) {
    const x = x0 + i * gap;
    if (i === 0) { // 我方水晶
      ctx.fillStyle = "#3fb9ff";
      ctx.fillRect(x - 9, y - 9, 18, 18);
    } else if (i === P.questions.length) { // 敌方水晶
      ctx.fillStyle = "#d64524";
      ctx.fillRect(x - 11, y - 11, 22, 22);
    } else {
      const down = i <= P.towersDown;
      const cur = i === P.qi + 1 && P.phase === "run";
      ctx.fillStyle = down ? "#55617a" : (cur ? "#ffd93b" : "#d64524");
      ctx.fillRect(x - 8, y - 8, 16, 16);
      if (down) {
        ctx.strokeStyle = "#aab6c8"; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 6, y + 6);
        ctx.moveTo(x + 6, y - 6); ctx.lineTo(x - 6, y + 6);
        ctx.stroke();
      }
      if (cur) {
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
        ctx.strokeRect(x - 11, y - 11, 22, 22);
      }
    }
  }
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y); ctx.lineTo(x0 + P.questions.length * gap, y);
  ctx.stroke();
}

function drawTower(x, baseY, hp, now) {
  const shake = hp <= 1 ? Math.sin(now * 20) * 2 : 0;
  const ty = baseY - 10 + shake;
  ctx.fillStyle = "#5c6b73";
  ctx.fillRect(x - 22, ty - 90, 44, 90);
  ctx.fillStyle = "#45525c";
  ctx.fillRect(x - 30, ty - 100, 60, 16);
  ctx.fillStyle = "#45525c";
  for (let i = 0; i < 3; i++) ctx.fillRect(x - 26 + i * 20, ty - 112, 12, 12);
  ctx.fillStyle = "#ffb02e";
  ctx.beginPath(); ctx.arc(x, ty - 60, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(x - 30, ty - 128, 60, 8);
  ctx.fillStyle = "#ff5f5f";
  ctx.fillRect(x - 30, ty - 128, 60 * Math.max(0, hp) / Math.max(1, P.questions.length), 8);
  if (hp < P.questions.length - 1) {
    ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 10, ty - 80); ctx.lineTo(x - 2, ty - 60); ctx.lineTo(x - 12, ty - 40);
    ctx.stroke();
  }
}

function drawBoss(x, baseY, now) {
  const bob = Math.sin(now * 2) * 6;
  const by = baseY - 74 + bob;
  ctx.fillStyle = "#3a2a55";
  ctx.beginPath(); ctx.ellipse(x, by, 46, 56, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#54407a";
  ctx.beginPath(); ctx.ellipse(x - 14, by - 18, 16, 22, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffb02e";
  ctx.beginPath();
  ctx.moveTo(x - 30, by - 40); ctx.lineTo(x - 44, by - 76); ctx.lineTo(x - 18, by - 52);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 30, by - 40); ctx.lineTo(x + 44, by - 76); ctx.lineTo(x + 18, by - 52);
  ctx.closePath(); ctx.fill();
  const blink = Math.sin(now * 4) > 0.9;
  ctx.fillStyle = blink ? "#552222" : "#ff3b3b";
  ctx.beginPath(); ctx.arc(x - 14, by - 8, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 14, by - 8, 7, 0, Math.PI * 2); ctx.fill();
  ctx.font = "bold 16px PingFang SC, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ff8a8a";
  ctx.fillText("BOSS · " + LEVELS[P.idx].boss, x, by - 92);
}

function drawBubble(x, y, text, selected, highlight) {
  const r = 48;
  ctx.save();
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
  ctx.fillStyle = "rgba(61,90,128,0.55)";
  ctx.beginPath(); ctx.arc(x - r + 14, y - r + 14, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(String(BUBBLE_X.indexOf(x) + 1), x - r + 14, y - r + 15);
  ctx.fillStyle = "#1d3557";
  const label = String(text);
  ctx.font = "bold " + (label.length > 4 ? 17 : 22) + "px PingFang SC, sans-serif";
  ctx.fillText(label, x, y + 1);
  ctx.restore();
}

function drawDisabledBubble(x, y, text) {
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = "#62717e";
  ctx.beginPath(); ctx.arc(x, y, 48, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#3d5a80"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, 48, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#1d3557";
  const label = String(text);
  ctx.font = "bold " + (label.length > 4 ? 17 : 22) + "px PingFang SC, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(label, x, y + 1);
  ctx.restore();
}

/* 英雄绘制（蛋仔本体 + 王者风格皮肤装饰） */
function drawHeroShape(c, x, y, s, wobble, hero, dizzy, now) {
  c.save();
  c.translate(x, y);
  c.rotate(wobble);
  c.scale(s, s);
  c.fillStyle = "rgba(0,0,0,0.25)";
  c.beginPath(); c.ellipse(0, 30, 30, 8, 0, 0, Math.PI * 2); c.fill();

  if (hero.id === "king") {
    c.fillStyle = "#8c1f10";
    c.beginPath();
    c.moveTo(-24, -20); c.quadraticCurveTo(-40, 10 + Math.sin(now * 3) * 3, -26, 28);
    c.lineTo(26, 28); c.quadraticCurveTo(40, 10 + Math.sin(now * 3 + 1) * 3, 24, -20);
    c.closePath(); c.fill();
  }
  if (hero.id === "swordsman") {
    c.strokeStyle = "#bfe9ff"; c.lineWidth = 5; c.lineCap = "round";
    c.beginPath(); c.moveTo(16, -40); c.lineTo(38, 18); c.stroke();
    c.strokeStyle = "#3d5a80"; c.lineWidth = 4;
    c.beginPath(); c.moveTo(14, -34); c.lineTo(24, -28); c.stroke();
  }

  const g = c.createRadialGradient(-8, -14, 6, 0, 0, 34);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.25, hero.color);
  g.addColorStop(1, hero.dark);
  c.fillStyle = g;
  c.beginPath(); c.ellipse(0, 0, 27, 33, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = "rgba(255,255,255,0.5)";
  c.beginPath(); c.ellipse(-10, -14, 9, 13, -0.4, 0, Math.PI * 2); c.fill();

  if (hero.id === "knight") {
    c.fillStyle = "#e8eef5";
    c.beginPath();
    c.moveTo(-4, -34); c.lineTo(0, -46); c.lineTo(4, -34);
    c.closePath(); c.fill();
    c.fillStyle = "#3fb9ff";
    c.beginPath(); c.arc(0, -40, 3.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#dfe8f2";
    c.beginPath(); c.arc(24, 6, 9, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#3fb9ff"; c.lineWidth = 2;
    c.beginPath();
    c.moveTo(24, 0); c.lineTo(24, 12);
    c.moveTo(18, 6); c.lineTo(30, 6);
    c.stroke();
  } else if (hero.id === "gunner") {
    c.fillStyle = "#3d5a80";
    c.fillRect(-18, -10, 36, 8);
    c.fillStyle = "#8ec9ff";
    c.beginPath(); c.arc(-9, -6, 4.5, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(9, -6, 4.5, 0, Math.PI * 2); c.fill();
  } else if (hero.id === "mage") {
    c.fillStyle = "#6b4fb8";
    c.beginPath();
    c.moveTo(-16, -28); c.lineTo(0, -54); c.lineTo(16, -28);
    c.closePath(); c.fill();
    c.fillStyle = "#ffe9a8";
    c.beginPath(); c.arc(0, -42, 3.4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#9B7BE0"; c.lineWidth = 3; c.lineCap = "round";
    c.beginPath(); c.moveTo(30, -6); c.lineTo(40, -30); c.stroke();
    c.fillStyle = "#c6a6f2";
    c.beginPath(); c.arc(41, -32, 4.5, 0, Math.PI * 2); c.fill();
  } else if (hero.id === "assassin") {
    c.fillStyle = "#3c465e";
    c.beginPath();
    c.moveTo(-27, -6); c.quadraticCurveTo(0, -44, 27, -6);
    c.lineTo(27, 2); c.quadraticCurveTo(0, -30, -27, 2);
    c.closePath(); c.fill();
    c.fillStyle = "#22283a";
    c.fillRect(-14, 0, 28, 7);
  } else if (hero.id === "swordsman") {
    c.fillStyle = "#e8f6ff";
    c.beginPath();
    c.moveTo(-22, -26); c.quadraticCurveTo(0, -40, 22, -26);
    c.lineTo(0, -22); c.closePath(); c.fill();
    c.strokeStyle = "#7fb6e0"; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-24, 8); c.quadraticCurveTo(-30, 14, -26, 24); c.stroke();
  } else if (hero.id === "king") {
    c.fillStyle = "#ffd93b";
    c.beginPath();
    c.moveTo(-13, -30); c.lineTo(-7, -46); c.lineTo(0, -34); c.lineTo(7, -46); c.lineTo(13, -30);
    c.closePath(); c.fill();
    c.fillStyle = "#d64524";
    c.beginPath(); c.arc(0, -34, 3.4, 0, Math.PI * 2); c.fill();
  }

  if (dizzy) {
    c.strokeStyle = "#333"; c.lineWidth = 2.4;
    [[-10, -4], [8, -4]].forEach(([ex, ey]) => {
      c.beginPath(); c.moveTo(ex - 5, ey - 5); c.lineTo(ex + 5, ey + 3);
      c.moveTo(ex + 5, ey - 5); c.lineTo(ex - 5, ey + 3); c.stroke();
    });
    c.beginPath(); c.arc(0, 12, 5, Math.PI, 0); c.stroke();
  } else {
    c.fillStyle = "#333";
    c.beginPath(); c.arc(-9, -2, 3.6, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(9, -2, 3.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = "rgba(255,120,120,0.5)";
    c.beginPath(); c.ellipse(-15, 5, 5, 3, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(15, 5, 5, 3, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#333"; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 4, 6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  }
  c.fillStyle = hero.dark;
  c.beginPath(); c.ellipse(-9, 32, 7, 4, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(9, 32, 7, 4, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}

/* ---------- 输入 ---------- */
canvas.addEventListener("pointerdown", e => {
  ensureAC();
  if (!P || P.phase !== "run") return;
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width);
  const my = (e.clientY - rect.top) * (H / rect.height);
  const q = P.questions[P.qi];
  q.disabled = q.disabled || [false, false, false];
  BUBBLE_X.forEach((bx, i) => {
    const by = 235;
    if (!q.disabled[i] && Math.hypot(mx - bx, my - by) <= 52) answer(i);
  });
});
document.addEventListener("keydown", e => {
  if (!P || $("screen-play").style.display === "none") return;
  if (["1", "2", "3"].includes(e.key) && P.phase === "run") {
    const q = P.questions[P.qi];
    if (!(q.disabled || [])[Number(e.key) - 1]) answer(Number(e.key) - 1);
  }
});

/* ---------- 技能 ---------- */
$("hud-skill").onclick = () => { ensureAC(); useSkill(); };
function useSkill() {
  if (!P || P.phase !== "run" || P.hero.skill === "shield" || P.skillUses <= 0) return;
  const q = P.questions[P.qi];
  q.disabled = q.disabled || [false, false, false];
  let used = true;
  switch (P.hero.skill) {
    case "time":
      P.t = Math.max(0, P.t - 6);
      showBanner("时间静止！+6 秒");
      break;
    case "remove": {
      const wrongs = [0, 1, 2].filter(i => i !== q.c && !q.disabled[i]);
      if (wrongs.length) { q.disabled[wrongs[0]] = true; showBanner("火力压制！已排除一个错误"); }
      else used = false;
      break;
    }
    case "remove2": {
      const wrongs = [0, 1, 2].filter(i => i !== q.c && !q.disabled[i]);
      if (wrongs.length >= 2) {
        q.disabled[wrongs[0]] = true; q.disabled[wrongs[1]] = true;
        showBanner("绝影无踪！二选一");
      } else if (wrongs.length === 1) {
        q.disabled[wrongs[0]] = true;
        showBanner("绝影无踪！已排除一个错误");
      } else used = false;
      break;
    }
    case "gold":
      P.goldBuff = 3;
      showBanner("剑气纵横！金币 ×3");
      break;
    case "all":
      P.t = Math.max(0, P.t - 4);
      P.goldBuff = 2;
      showBanner("王者降临！+4 秒 & 金币 ×2");
      break;
    default:
      used = false;
  }
  if (used) {
    P.skillUses--;
    sfx.skill();
    updateHUD();
  }
}
function showBanner(text) {
  P.banner = { text: text, life: 1.6, maxLife: 1.6 };
}

function spawnConfetti(x, y, big) {
  const colors = ["#ff5f5f", "#ffd93b", "#6bcb77", "#4d96ff", "#c6a6f2", "#ffb02e"];
  const n = big ? 40 : 22;
  for (let i = 0; i < n; i++) {
    P.particles.push({
      x: x, y: y,
      vx: (Math.random() - 0.5) * (big ? 420 : 320),
      vy: -Math.random() * (big ? 380 : 300) - 60,
      r: 3 + Math.random() * 4,
      color: colors[ri(0, colors.length - 1)],
      life: 0.9 + Math.random() * 0.4, maxLife: 1.2
    });
  }
}
function spawnFloat(text, color, x, y) {
  P.floats.push({ text: text, color: color, x: x, y: y, life: 1.1 });
}

/* ---------- 答题 ---------- */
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
    P.towersDown++;
    const gained = 2 * (P.goldBuff || 1) + (isBossQ() ? 5 : 0);
    P.coinsEarned += gained;
    spawnConfetti(isBossQ() ? 700 : BUBBLE_X[i], isBossQ() ? 300 : 235, isBossQ());
    spawnFloat("+" + gained + " 金币", "#ffd93b", isBossQ() ? 640 : BUBBLE_X[i], 160);
    const killText = P.combo > 5 ? "超神！LEGENDARY！" : KILL_TEXTS[P.combo];
    showBanner(P.combo === 1 ? killText : killText + (isBossQ() ? " · 击败 BOSS！" : ""));
    sfx.correct(); sfx.coin();
    if (P.combo >= 2) sfx.kill();
    P.goldBuff = 1;
  } else {
    if (P.shield && P.hero.skill === "shield") {
      P.shield = false;
      spawnFloat("🛡 圣盾抵挡！", "#7ec8ff", 390, 150);
      showBanner("圣盾抵挡了一次伤害！");
    } else {
      P.combo = 0;
      P.hearts--;
      if (i === -1) spawnFloat("时间到啦！", "#ff8a8a", 390, 160);
      else spawnFloat("再想一想～", "#ff8a8a", BUBBLE_X[i], 160);
      sfx.wrong();
    }
  }
  updateHUD();
}

function nextQuestion() {
  P.qi++;
  if (P.hearts <= 0 || P.qi >= P.questions.length) { endLevel(); return; }
  P.phase = "run";
  P.t = 0;
  P.picked = -1;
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

  const rating = fail ? "D" : (wrongs === 0 ? "S" : wrongs === 1 ? "A" : wrongs === 2 ? "B" : "C");
  const ratingColors = { S: "#f0a92e", A: "#3fb9ff", B: "#6bcb77", C: "#8a97a5", D: "#e35d5d" };
  const badge = $("result-mvp");
  badge.textContent = "MVP · " + rating;
  badge.style.background = ratingColors[rating];

  $("result-title").textContent = fail ? "未能推掉水晶…" : "Victory！推塔成功！";
  $("result-level").textContent = "第 " + (P.idx + 1) + " 关 · " + LEVELS[P.idx].name +
    (fail ? "" : " · 击败 " + LEVELS[P.idx].boss);
  $("result-stars").innerHTML = "★".repeat(stars) + '<span class="dim">' + "★".repeat(3 - stars) + "</span>";
  $("result-detail").textContent =
    "推塔 " + P.towersDown + " / " + P.questions.length + " · 失误 " + wrongs +
    " · 金币 +" + (P.coinsEarned + bonus) + (bonus > 0 ? "（含首通奖励 +" + bonus + "）" : "");
  const hasNext = P.idx + 1 < LEVELS.length;
  $("btn-next").style.display = (!fail && hasNext) ? "inline-block" : "none";
  showScreen("screen-result");
  if (fail) sfx.lose(); else sfx.win();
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
  if (confirm("确定要清空所有进度（段位、星星、金币、英雄）吗？")) {
    const sound = save.sound;
    save = { coins: 0, stars: {}, skins: ["knight"], skin: "knight", sound: sound };
    persist();
    renderHome(); renderMap(); renderShop();
  }
};

/* ---------- 初始化 ---------- */
$("btn-mute").textContent = save.sound ? "🔊" : "🔇";
renderHome();
showScreen("screen-home");
