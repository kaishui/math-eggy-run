"use strict";
/* ============================================================
 * 数学蛋仔大冒险 - 题目生成器
 * 知识点对齐：广州市小学数学（人教版）一年级上册 ~ 二年级下册
 * ============================================================ */

function ri(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function pick(arr) { return arr[ri(0, arr.length - 1)]; }
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = ri(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* 生成三个候选答案，correct 为正确项 */
function makeQA(q, correct, wrongs) {
  const opts = shuffle([correct].concat(wrongs));
  return { q: q, a: opts, c: opts.indexOf(correct) };
}

/* 围绕正确答案造干扰项（算术类） */
function distractors(ans, opts) {
  const cand = opts || [ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10];
  const out = [];
  for (const d of shuffle(cand)) {
    if (d !== ans && d >= 0 && !out.includes(d) && out.length < 2) out.push(d);
  }
  let k = 1;
  while (out.length < 2) {
    const d = ans + (ans >= 3 ? -k : k);
    if (d !== ans && d >= 0 && !out.includes(d)) out.push(d);
    k++;
  }
  return out;
}

function arith(q, ans, cand) {
  return makeQA(q, String(ans), distractors(ans, cand).map(String));
}

/* ---------- 时钟 SVG ---------- */
function clockSVG(h, half) {
  const cx = 60, cy = 60, r = 52;
  const hourAngle = ((h % 12) + (half ? 0.5 : 0)) * 30;
  const minAngle = half ? 30 : 0;
  function hand(angle, len, w, color) {
    const a = (angle - 90) * Math.PI / 180;
    const x2 = cx + len * Math.cos(a), y2 = cy + len * Math.sin(a);
    return '<line x1="' + cx + '" y1="' + cy + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) +
      '" stroke="' + color + '" stroke-width="' + w + '" stroke-linecap="round"/>';
  }
  let ticks = "";
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 - 90) * Math.PI / 180;
    const x1 = (cx + (r - 7) * Math.cos(a)).toFixed(1), y1 = (cy + (r - 7) * Math.sin(a)).toFixed(1);
    const x2 = (cx + (r - 2) * Math.cos(a)).toFixed(1), y2 = (cy + (r - 2) * Math.sin(a)).toFixed(1);
    ticks += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#9aa7b8" stroke-width="2"/>';
  }
  return '<svg viewBox="0 0 120 120" width="104" height="104" style="vertical-align:middle">' +
    '<circle cx="60" cy="60" r="54" fill="#fff" stroke="#3d5a80" stroke-width="4"/>' + ticks +
    hand(hourAngle, 27, 6, "#3d5a80") + hand(minAngle, 41, 4, "#e56a95") +
    '<circle cx="60" cy="60" r="4" fill="#3d5a80"/></svg>';
}

function timeLabel(h, half) { return half ? (h + "时半") : (h + "时"); }

function genClock() {
  const h = ri(1, 12);
  const half = Math.random() < 0.5;
  const correct = timeLabel(h, half);
  const wrongs = [];
  if (half) { wrongs.push(timeLabel(h, false)); }
  else { wrongs.push(timeLabel(h, true)); }
  let h2 = h;
  while (h2 === h) h2 = ri(1, 12);
  wrongs.push(timeLabel(h2, half));
  return makeQA({ html: clockSVG(h, half) + '<div>钟面上表示的时间是多少？</div>' },
    correct, shuffle(wrongs).slice(0, 2));
}

/* ============================================================
 * 各关卡题目生成器（循序渐进，与人教版目录对应）
 * ============================================================ */

/* L1 一上：10以内加减法 */
function genL1() {
  if (Math.random() < 0.5) {
    const a = ri(1, 9), b = ri(1, 10 - a);
    return arith(a + " + " + b + " = ？", a + b);
  }
  const a = ri(2, 10), b = ri(1, a - 1);
  return arith(a + " - " + b + " = ？", a - b);
}

/* L2 一上：20以内不进位加法、不退位减法 */
function genL2() {
  const t = ri(0, 2);
  if (t === 0) {
    const a = ri(1, 9);
    return arith("10 + " + a + " = ？", 10 + a);
  }
  if (t === 1) {
    const shi = ri(1, 1), ge = ri(1, 8), b = ri(1, 9 - ge); // 十几加几不进位
    const n = shi * 10 + ge;
    return arith(n + " + " + b + " = ？", n + b);
  }
  const ge = ri(2, 9), b = ri(1, ge - 1); // 十几减几不退位
  const n = 10 + ge;
  return arith(n + " - " + b + " = ？", n - b);
}

/* L3 一上：20以内进位加（凑十法）、退位减（破十法） */
function genL3() {
  if (Math.random() < 0.55) {
    const a = ri(2, 9), b = ri(Math.max(2, 11 - a), 9);
    return arith(a + " + " + b + " = ？", a + b, [a + b - 1, a + b + 1, a + b + 10, a - b]);
  }
  const ge = ri(1, 8), b = ri(ge + 1, 9); // 退位：1ge - b，b > 个位
  const n = 10 + ge;
  return arith(n + " - " + b + " = ？", n - b, [n - b + 1, n - b - 1, n - b + 10, n + b]);
}

/* L4 一上：认识钟表（整时、半时） */
function genL4() { return genClock(); }

/* L5 一下：20以内连加、连减、加减混合 */
function genL5() {
  const t = ri(0, 2);
  if (t === 0) {
    const a = ri(2, 8), b = ri(1, Math.min(9, 19 - a)), c = ri(1, a + b - 1);
    return arith(a + " + " + b + " - " + c + " = ？", a + b - c);
  }
  if (t === 1) {
    const a = ri(9, 18), b = ri(1, a - 1), c = ri(1, 19 - (a - b));
    return arith(a + " - " + b + " + " + c + " = ？", a - b + c);
  }
  const a = ri(2, 6), b = ri(1, 6), c = ri(1, 6);
  if (a + b + c <= 20) return arith(a + " + " + b + " + " + c + " = ？", a + b + c);
  return arith(a + " + " + b + " - " + c + " = ？", a + b - c);
}

/* L6 一下：认识人民币 */
function genL6() {
  const t = ri(0, 3);
  if (t === 0) {
    // 元与角的换算
    if (Math.random() < 0.5) return arith("1 元 = （　）角", 10, [5, 100, 1]);
    const yuan = ri(2, 9), jiao = ri(1, 9);
    return arith(yuan + " 元 " + jiao + " 角 = （　）角", yuan * 10 + jiao, [jiao * 10 + yuan, yuan * 10 + jiao + 1, yuan * 10]);
  }
  if (t === 1) {
    // 几十几角 = 几元几角
    const yuan = ri(1, 9), jiao = pick([2, 5, 8]);
    const total = yuan * 10 + jiao;
    const correct = yuan + " 元 " + jiao + " 角";
    const wrongs = shuffle([jiao + " 元 " + yuan + " 角", (yuan + 1) + " 元 " + jiao + " 角", (total) + " 元 " + jiao + " 角"]);
    return makeQA(total + " 角 = （　）", correct, shuffle(wrongs).slice(0, 2));
  }
  if (t === 2) {
    // 付钱找零
    const price = ri(2, 9);
    const pay = 10;
    return arith("一支铅笔 " + price + " 角，付了 1 元（10 角），应找回（　）角", pay - price, [pay - price + 1, price, 10 + price]);
  }
  // 合计
  const a = ri(2, 8), b = ri(1, 11 - a);
  return arith("一块橡皮 " + a + " 元，一把尺子 " + b + " 元，一共（　）元", a + b, [a + b + 1, Math.abs(a - b), a + b + 10]);
}

/* L7 一下：100以内加减（不进位、不退位） */
function genL7() {
  const t = ri(0, 2);
  if (t === 0) {
    const a = ri(2, 8) * 10, b = ri(1, 9) * 10;
    return arith(a + " + " + b + " = ？", a + b);
  }
  if (t === 1) {
    const a = ri(2, 8) * 10 + ri(1, 8), b = ri(1, 9) * 10;
    const big = Math.max(a, b), small = Math.min(a, b);
    return arith(big + " - " + small + " = ？", big - small);
  }
  const a = ri(2, 8) * 10 + ri(1, 8), b = ri(1, 9);
  if (Math.random() < 0.5) return arith(a + " + " + b + " = ？", a + b);
  return arith(a + " - " + b + " = ？", a - b);
}

/* L8 二上：100以内进位加、退位减 */
function genL8() {
  const t = ri(0, 2);
  if (t === 0) {
    const a = ri(2, 8) * 10 + ri(3, 9), b = ri(2, 9);
    if (a % 10 + b >= 10) return arith(a + " + " + b + " = ？", a + b, [a + b, a + b + 10, a - b, a + b - 1]);
    return arith(a + " + " + b + " = ？", a + b);
  }
  if (t === 1) {
    const a = ri(2, 8) * 10 + ri(0, 3), b = ri(4, 9); // 个位小，退位
    return arith(a + " - " + b + " = ？", a - b, [a - b + 1, a - b - 10, a + b]);
  }
  const a = ri(2, 7) * 10 + ri(3, 9), b = ri(1, 8) * 10 + ri(3, 9);
  if (Math.random() < 0.5) {
    if (a % 10 + b % 10 < 10) return arith(a + " + " + (b + 10) + " = ？", a + b + 10);
    return arith(a + " + " + b + " = ？", a + b);
  }
  const big = Math.max(a, b) + 20, small = Math.min(a, b);
  if (big % 10 >= small % 10) return arith(big + " - " + small + " = ？", big - small);
  return arith(big + " - " + small + " = ？", big - small);
}

/* L9 二上：表内乘法（九九乘法表） */
function genL9() {
  const a = ri(2, 9), b = ri(2, 9);
  return arith(a + " × " + b + " = ？", a * b, [a * b + a, a * b - b, a + b, a * b + 10]);
}

/* L10 二上：长度单位（米、厘米） */
const LEN_ITEMS = [
  { q: "课桌的高约 70（　）", ans: "厘米" },
  { q: "楼房的高约 20（　）", ans: "米" },
  { q: "一根跳绳长约 2（　）", ans: "米" },
  { q: "数学课本长约 26（　）", ans: "厘米" },
  { q: "小明的身高约 120（　）", ans: "厘米" },
  { q: "教室的黑板长约 4（　）", ans: "米" },
  { q: "一支铅笔长约 18（　）", ans: "厘米" },
  { q: "操场跑道一圈约 200（　）", ans: "米" }
];
function genL10() {
  if (Math.random() < 0.45) {
    const t = ri(0, 3);
    if (t === 0) return arith("1 米 = （　）厘米", 100, [10, 50, 1]);
    if (t === 1) return arith("100 厘米 = （　）米", 1, [10, 100, 2]);
    if (t === 2) {
      const m = ri(2, 9);
      return arith(m + " 米 = （　）厘米", m * 100, [m * 10, m + 100, m * 100 + 100]);
    }
    const cm = ri(2, 9) * 100;
    return arith(cm + " 厘米 = （　）米", cm / 100, [cm / 10, cm / 100 + 1, cm / 100 + 10]);
  }
  const it = pick(LEN_ITEMS);
  const wrongs = it.ans === "米" ? ["厘米", "元"] : ["米", "角"];
  return makeQA(it.q, it.ans, shuffle(wrongs).slice(0, 2));
}

/* L11 二下：表内除法 */
function genL11() {
  const a = ri(2, 9), b = ri(2, 9), c = a * b;
  if (Math.random() < 0.5) return arith(c + " ÷ " + a + " = ？", b, [b + 1, b - 1 >= 1 ? b - 1 : b + 2, a, c - b]);
  return arith(c + " ÷ " + b + " = ？", a, [a + 1, a - 1 >= 1 ? a - 1 : a + 2, b, c - a]);
}

/* L12 二下：混合运算 + 综合挑战 */
function genL12() {
  if (Math.random() < 0.55) {
    const t = ri(0, 3);
    if (t === 0) { const a = ri(2, 6), b = ri(2, 6), c = ri(1, 9); return arith(a + " × " + b + " + " + c + " = ？", a * b + c, [a * b, a * b + c + 1, a + b + c]); }
    if (t === 1) { const a = ri(2, 6), b = ri(2, 6), c = ri(1, a * b - 2); return arith(a + " × " + b + " - " + c + " = ？", a * b - c, [a * b, a * b - c - 1, a * b + c]); }
    if (t === 2) { const b = ri(2, 5), c = ri(2, 4), d = ri(2, 9); const c2 = b * c; return arith(c2 + " ÷ " + b + " + " + d + " = ？", c + d, [c2 + d, b + d, c + d - 1]); }
    const a = ri(2, 9), b = ri(2, 9), c = ri(1, 15);
    return arith(c + " + " + (a * b) + " ÷ " + a + " = ？", c + b, [c + a, b, c + a * b]);
  }
  // 综合复习前面所有口算类型
  const gens = [genL1, genL2, genL3, genL5, genL7, genL8, genL9, genL11];
  return pick(gens)();
}

/* ---------- 关卡定义 ---------- */
const LEVELS = [
  { name: "泡泡湾",   grade: "一年级上", topic: "10 以内加减法",             boss: "泡泡魔王",   tip: "加法是把两部分合起来，减法是从总数里去掉一部分。跟着英雄一起数一数吧！", gen: genL1 },
  { name: "糖果林",   grade: "一年级上", topic: "20 以内不进位加、不退位减", boss: "糖果巨龙",   tip: "十几加几，先算个位；十几减几，个位够减就直接减。10 是你的好朋友哦！", gen: genL2 },
  { name: "彩虹桥",   grade: "一年级上", topic: "20 以内进位加、退位减",     boss: "彩虹龙",     tip: "凑十法：看大数，拆小数，凑成十；破十法：先减10，再补回来。推塔去！", gen: genL3 },
  { name: "滴答镇",   grade: "一年级上", topic: "认识钟表（整时、半时）",    boss: "时之魔像",   tip: "分针指着12是整时，分针指着6是半时；时针走过几就是几时多。看仔细！", gen: genL4 },
  { name: "云朵坡",   grade: "一年级下", topic: "20 以内连加、连减、加减混合", boss: "云中雷兽", tip: "从左往右，一步一步算；把前两个数的得数记在心里，再算下一步。", gen: genL5 },
  { name: "金币市集", grade: "一年级下", topic: "认识人民币",                boss: "贪财地精",   tip: "1 元 = 10 角。买东西付钱多付了，就要找回差价。算清楚再付钱哦！", gen: genL6 },
  { name: "积木城",   grade: "一年级下", topic: "100 以内加减（不进位、不退位）", boss: "积木泰坦", tip: "整十数相加，只要十位相加；两位数加减一位数，个位和个位对齐。", gen: genL7 },
  { name: "齿轮山",   grade: "二年级上", topic: "100 以内进位加、退位减",    boss: "齿轮魔像",   tip: "个位相加满十，向十位进 1；个位不够减，从十位退 1 再减。列竖式更清楚！", gen: genL8 },
  { name: "星星塔",   grade: "二年级上", topic: "表内乘法（九九乘法表）",    boss: "星之守护者", tip: "乘法是相同加数连加的简便算法。背熟乘法口诀，一鼓作气推上高地！", gen: genL9 },
  { name: "尺子谷",   grade: "二年级上", topic: "长度单位（米、厘米）",      boss: "巨尺怪",     tip: "量比较短的物体用厘米，量比较长的物体用米；1 米 = 100 厘米。", gen: genL10 },
  { name: "分享岛",   grade: "二年级下", topic: "表内除法",                  boss: "贪婪章鱼",   tip: "把总数平均分成几份，用除法；想乘法口诀就能算出商！", gen: genL11 },
  { name: "王者峡谷·总决赛", grade: "二年级下", topic: "混合运算 + 全部知识综合挑战", boss: "暗影主宰", tip: "先乘除，后加减；有括号先算括号。击败暗影主宰，你就是峡谷数学王者！", gen: genL12 }
];

const QUESTIONS_PER_LEVEL = 10;

/* 生成一关的题目（去重） */
function buildQuestions(levelIdx) {
  const gen = LEVELS[levelIdx].gen;
  const list = [];
  const seen = {};
  let guard = 0;
  while (list.length < QUESTIONS_PER_LEVEL && guard < 300) {
    guard++;
    const q = gen();
    const key = (q.q.html ? q.q.html : q.q) + "|" + q.a[q.c];
    if (seen[key]) continue;
    seen[key] = true;
    list.push(q);
  }
  while (list.length < QUESTIONS_PER_LEVEL) list.push(gen());
  return list;
}
