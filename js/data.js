"use strict";
/* ============================================================
 * 数学蛋仔大冒险 - 题目生成器（安全版 · 5 档自适应难度）
 * 知识点对齐：广州市小学数学（人教版）一年级上册 ~ 二年级下册
 *
 * 对外契约：LEVELS / QUESTIONS_PER_LEVEL / DIFF_LABELS /
 *           buildQuestions(levelIdx, difficulty) / validateQuestion(q)
 * 每题：{ q: string | {html:string}, a: 3 个互异短字符串, c: 0|1|2 }
 * ============================================================ */

const DIFF_LABELS = [
  "入门·稳扎稳打",
  "基础·小试牛刀",
  "进阶·略有挑战",
  "挑战·火力全开",
  "巅峰·王者试炼"
];
const QUESTIONS_PER_LEVEL = 10;

/* ---------- 基础随机与校验工具 ---------- */
function ri(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  if (a > b) { const t = a; a = b; b = t; }
  a = Math.ceil(a); b = Math.floor(b);
  if (b < a) return a;
  return Math.floor(Math.random() * (b - a + 1)) + a;
}
function pick(arr) { return arr && arr.length ? arr[ri(0, arr.length - 1)] : undefined; }
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = ri(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function normDiff(d) {
  const n = Number(d);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(5, Math.round(n)));
}
/* 难度分档：主档位 (d-1)*10 + 档内真实复杂度 0~9，保证不同档位不重叠 */
function diffScore(d, k) { return (d - 1) * 10 + Math.max(0, Math.min(9, Math.floor(k || 0))); }

/* 严格校验题目结构（泡泡半径 48px、字号最大 17px，选项必须短且无标签） */
function validateQuestion(q) {
  if (!q || typeof q !== "object" || Array.isArray(q)) return false;
  let stem;
  if (typeof q.q === "string") stem = q.q;
  else if (q.q && typeof q.q === "object" && typeof q.q.html === "string") stem = q.q.html;
  else return false;
  if (!stem.trim() || stem.length > 2500) return false;
  if (!Array.isArray(q.a) || q.a.length !== 3) return false;
  if (!Number.isInteger(q.c) || q.c < 0 || q.c > 2) return false;
  const seen = new Set();
  for (let i = 0; i < 3; i++) {
    const s = q.a[i];
    if (typeof s !== "string") return false;
    if (!s.trim() || s.length > 10) return false;
    if (/[<>]/.test(s)) return false;                 // 严禁 HTML 标签/尖括号
    if (/^\s*[-−]/.test(s)) return false;              // 负数不可出现
    if (seen.has(s)) return false;
    seen.add(s);
  }
  return true;
}

/* ---------- 安全题目构造 ----------
 * makeQA 永远输出 3 个互异短字符串；候选不足时自动补齐，绝不产生 undefined。
 * _answer / _score 为非枚举元数据，供测试校验，不影响 game.js 可见的 {q,a,c}。 */
function makeQA(q, correct, wrongs, score) {
  if (correct === undefined || correct === null) return null;
  const cStr = String(correct);
  if (!cStr || /[<>]/.test(cStr) || cStr.length > 10) return null;
  const seen = new Set([cStr]);
  const pool = [];
  for (const w of shuffle(Array.isArray(wrongs) ? wrongs : [])) {
    if (w === undefined || w === null) continue;
    const s = String(w);
    if (!s || s.length > 10 || /[<>]/.test(s) || /^\s*[-−]/.test(s) || seen.has(s)) continue;
    seen.add(s);
    pool.push(s);
    if (pool.length === 2) break;
  }
  if (pool.length < 2) {
    const n = Number(cStr);
    if (Number.isInteger(n) && n >= 0) {
      for (const d of shuffle([n + 1, n - 1, n + 2, n - 2, n + 10, n - 10, n + 3, n + 5, n + 20])) {
        if (pool.length >= 2) break;
        if (d >= 0 && !seen.has(String(d))) { seen.add(String(d)); pool.push(String(d)); }
      }
    }
    let k = 1;
    while (pool.length < 2) {
      const s = (cStr + "·" + k).slice(0, 10);
      k++;
      if (!seen.has(s)) { seen.add(s); pool.push(s); }
    }
  }
  const opts = shuffle([cStr, pool[0], pool[1]]);
  const obj = { q: q, a: opts, c: opts.indexOf(cStr) };
  Object.defineProperty(obj, "_answer", { value: cStr, enumerable: false });
  Object.defineProperty(obj, "_score", { value: typeof score === "number" ? score : 0, enumerable: false });
  return obj;
}

/* 数字干扰项：贴合孩子常见错法（差 1/差 2、差 10、抄错运算符、进退位漏算） */
function numCands(ans, extras) {
  const base = [ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10, ans + 3];
  return base.concat(Array.isArray(extras) ? extras : []);
}
function distractors(ans, cand) {
  if (!Number.isInteger(ans) || ans < 0) return [];
  const out = [];
  const seen = new Set([ans]);
  const pool = (cand && cand.length) ? cand : numCands(ans);
  for (const d of shuffle(pool)) {
    if (!Number.isInteger(d) || d < 0 || seen.has(d)) continue;
    seen.add(d); out.push(d);
    if (out.length === 2) break;
  }
  for (const d of shuffle(numCands(ans, [ans + 4, ans - 4, ans + 20]))) {
    if (out.length >= 2) break;
    if (d >= 0 && !seen.has(d)) { seen.add(d); out.push(d); }
  }
  return out;
}
function arith(q, ans, cand, score) {
  if (!Number.isInteger(ans) || ans < 0 || ans > 9999) return null;
  return makeQA(q, String(ans), distractors(ans, cand), score);
}

/* ---------- 时钟 SVG ---------- */
function clockSVG(h, half) {
  const cx = 60, cy = 60, r = 52;
  const hourAngle = ((h % 12) + (half ? 0.5 : 0)) * 30;
  const minAngle = half ? 180 : 0; // 半时分针指向 6（180°）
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

/* ============================================================
 * 12 关生成器（每关均接受 difficulty = 1~5，梯度真实递增）
 * ============================================================ */

/* L1 一上：10 以内加减法 */
function genL1(difficulty) {
  const d = normDiff(difficulty);
  const maxTotal = [5, 7, 9, 10, 10][d - 1];
  const r = Math.random();
  if (d >= 5 && r < 0.3) {
    const a = ri(2, 6), b = ri(1, Math.min(5, 10 - a)), c = ri(1, Math.min(4, a + b - 1));
    return arith(a + " + " + b + " - " + c + " = ？", a + b - c,
      numCands(a + b - c, [a + b, a - c]), diffScore(d, 9));
  }
  if (d >= 4 && r < 0.65) {
    const total = ri(4, 10), part = ri(1, total - 1), miss = total - part;
    if (Math.random() < 0.5) return arith(part + " + （　） = " + total, miss,
      numCands(miss, [part, total]), diffScore(d, 8));
    return arith(total + " - （　） = " + part, miss,
      numCands(miss, [part, total]), diffScore(d, 8));
  }
  if (Math.random() < 0.55) {
    const a = ri(1, maxTotal - 1), b = ri(1, maxTotal - a);
    return arith(a + " + " + b + " = ？", a + b,
      numCands(a + b, [a - b, a + b + 10]), diffScore(d, a + b));
  }
  const a = ri(2, maxTotal), b = ri(1, a - 1);
  return arith(a + " - " + b + " = ？", a - b,
    numCands(a - b, [a + b, a - b + 10]), diffScore(d, a));
}

/* L2 一上：20 以内不进位加法、不退位减法 */
function genL2(difficulty) {
  const d = normDiff(difficulty);
  const bMax = [3, 4, 6, 8, 9][d - 1];
  const geMax = [4, 6, 7, 8, 9][d - 1];
  const r = Math.random();
  if (d <= 2 && r < 0.28) {
    const a = ri(1, d === 1 ? 4 : 9);
    return arith("10 + " + a + " = ？", 10 + a,
      numCands(10 + a, [a, 10 - a, a + 10]), diffScore(d, a));
  }
  if (d >= 4 && r < 0.22) {
    const ge = ri(1, Math.min(8, geMax - 1));
    const b = ri(1, Math.min(bMax, 9 - ge));
    const n = 10 + ge;
    if (Math.random() < 0.5) return arith(n + " + （　） = " + (n + b), b,
      numCands(b, [ge, n - 10, b + 10]), diffScore(d, 8));
    return arith(n + " - （　） = " + (n - b), b,
      numCands(b, [ge, n - 10, b + 10]), diffScore(d, 8));
  }
  if (Math.random() < 0.5) {
    const ge = ri(1, Math.min(8, geMax - 1));
    const b = ri(1, Math.min(bMax, 9 - ge)); // ge + b <= 9，严格不进位
    const n = 10 + ge, ans = n + b;
    return arith(n + " + " + b + " = ？", ans,
      numCands(ans, [ge + b, ans - 10, n - b]), diffScore(d, ge + b));
  }
  const ge = ri(2, Math.min(9, geMax));
  const b = ri(1, Math.min(bMax, ge - 1));   // b < ge，严格不退位
  const n = 10 + ge, ans = n - b;
  return arith(n + " - " + b + " = ？", ans,
    numCands(ans, [ge + b, ans + 10, n + b]), diffScore(d, ge));
}

/* L3 一上：20 以内进位加（凑十法）、退位减（破十法） */
function genL3(difficulty) {
  const d = normDiff(difficulty);
  const maxSum = [13, 15, 17, 19, 19][d - 1];
  const maxB = [4, 6, 8, 9, 9][d - 1];
  const maxGe = [3, 5, 7, 8, 8][d - 1];
  const r = Math.random();
  if (d >= 4 && r < 0.2) {
    // 进位加 / 退位减 求未知数
    if (Math.random() < 0.5) {
      const a = ri(4, 9), b = ri(Math.max(2, 11 - a), 9);
      const sum = a + b; // >= 11，必有进位
      return arith(a + " + （　） = " + sum, b,
        numCands(b, [a, sum - 10, b + 10]), diffScore(d, 9));
    }
    const ge = ri(1, maxGe), b = ri(ge + 1, maxB);
    const n = 10 + ge, ans = n - b; // 必有退位，1~9
    return arith(n + " - （　） = " + ans, b,
      numCands(b, [ge, ans, b + 10]), diffScore(d, 9));
  }
  const carry = (d <= 2) ? (Math.random() < 0.6) : (Math.random() < 0.5);
  if (carry) {
    const a = ri(2, 9);
    const b = ri(Math.max(2, 11 - a), Math.min(9, maxSum - a)); // a + b ∈ [11, maxSum]
    const ans = a + b;
    // 常见错：漏进位(ans-10)、差1、抄成减法
    return arith(a + " + " + b + " = ？", ans,
      numCands(ans, [ans - 10, a - b, (10 - a) + b, ans - 2]),
      diffScore(d, ans - 10));
  }
  const ge = ri(1, maxGe);
  const b = ri(ge + 1, maxB);               // b > ge，必退位
  const n = 10 + ge, ans = n - b;           // 1~9，非负
  // 常见错：破十时顺序错(b-ge)、少算/多算1、忘退位(+10)
  return arith(n + " - " + b + " = ？", ans,
    numCands(ans, [b - ge, ge + b, ans + 10, 10 - b + ge - 1]),
    diffScore(d, ge + b));
}

/* L4 一上：认识钟表（整时、半时） */
function genClock(difficulty) {
  const d = normDiff(difficulty);
  const maxHour = [5, 8, 10, 12, 12][d - 1];
  const halfProb = [0.12, 0.32, 0.5, 0.55, 0.6][d - 1];
  const h = ri(1, maxHour);
  const half = Math.random() < halfProb;
  const correct = timeLabel(h, half);
  const cands = [timeLabel(h, !half)]; // 整时/半时看错
  const steps = d <= 2 ? [1] : shuffle([1, -1]);
  for (const s of steps) {
    const h2 = ((h - 1 + s + 12) % 12) + 1;
    cands.push(timeLabel(h2, half));
    if (d >= 4) cands.push(timeLabel(h2, !half));
  }
  return makeQA({ html: clockSVG(h, half) + '<div>钟面上表示的时间是多少？</div>' },
    correct, cands, diffScore(d, h));
}
function genL4(difficulty) { return genClock(difficulty); }

/* L5 一下：20 以内连加、连减、加减混合 */
function genL5(difficulty) {
  const d = normDiff(difficulty);
  const maxVal = [10, 14, 18, 20, 20][d - 1];
  const steps = d === 5 ? 3 : 2;
  let cur = ri(2, Math.min(5 + d, maxVal - 2));
  let expr = String(cur);
  const partials = [];
  for (let s = 0; s < steps; s++) {
    let plus = Math.random() < (s === 0 ? 0.65 : 0.5);
    if (cur <= 1) plus = true;
    if (cur >= maxVal) plus = false;
    if (plus) {
      const b = ri(1, maxVal - cur);
      expr += " + " + b;
      partials.push(cur);
      cur += b;
    } else {
      const b = ri(1, cur - 1);
      expr += " - " + b;
      partials.push(cur);
      cur -= b;
    }
  }
  return arith(expr + " = ？", cur,
    numCands(cur, partials.concat([cur + 10, cur - 10])),
    diffScore(d, steps * 3 + Math.floor(maxVal / 3)));
}

/* L6 一下：认识人民币 */
function moneyStr(y, j) { return j > 0 ? (y + " 元 " + j + " 角") : (y + " 元"); }
function moneyWrongs(y, j) {
  const list = [];
  if (j > 0) list.push(moneyStr(j, y));            // 元角颠倒
  list.push(moneyStr(y + 1, j), moneyStr(y + 2, j));
  if (y > 1) list.push(moneyStr(y - 1, j));
  if (j > 0 && j < 9) list.push(moneyStr(y, j + 1));
  if (j > 1) list.push(moneyStr(y, j - 1));
  if (j > 0 && 10 - j !== j) list.push(moneyStr(y + 1, 10 - j)); // 凑十错
  return list;
}
function genL6(difficulty) {
  const d = normDiff(difficulty);
  const r = Math.random();
  if (d === 1) {
    if (r < 0.4) return arith("1 元 = （　）角", 10, numCands(10, [5, 100, 1, 20]), diffScore(d, 2));
    if (r < 0.7) {
      const y = ri(2, 4);
      return arith(y + " 元 = （　）角", y * 10, numCands(y * 10, [y, 100, y * 10 + 10]), diffScore(d, y));
    }
    const a = ri(1, 5), b = ri(1, 5);
    return arith("橡皮 " + a + " 元，尺子 " + b + " 元，一共（　）元", a + b,
      numCands(a + b, [Math.abs(a - b), a + b + 10]), diffScore(d, a + b));
  }
  if (d === 2) {
    if (r < 0.4) {
      const y = ri(1, 5), j = ri(1, 9);
      return arith(y + " 元 " + j + " 角 = （　）角", y * 10 + j,
        numCands(y * 10 + j, [j * 10 + y, y * 10, y + j]), diffScore(d, j));
    }
    if (r < 0.7) {
      const price = ri(2, 9);
      return arith("文具 " + price + " 角，付 1 元，找回（　）角", 10 - price,
        numCands(10 - price, [price, 10 + price]), diffScore(d, price));
    }
    const y = ri(1, 4), j = ri(2, 9), total = y * 10 + j;
    return makeQA(total + " 角 = （　）", moneyStr(y, j), moneyWrongs(y, j), diffScore(d, j));
  }
  if (d === 3) {
    if (r < 0.4) {
      const y = ri(1, 9), j = ri(1, 9), total = y * 10 + j;
      return makeQA(total + " 角 = （　）", moneyStr(y, j), moneyWrongs(y, j), diffScore(d, total % 10));
    }
    if (r < 0.7) {
      const price = ri(2, 9);
      return arith("笔 " + price + " 角，付 1 元，应找回（　）角", 10 - price,
        numCands(10 - price, [price, 10 + price]), diffScore(d, price));
    }
    const a = ri(2, 8), b = ri(1, Math.min(8, 12 - a));
    return arith("本子 " + a + " 元，笔 " + b + " 元，一共（　）元", a + b,
      numCands(a + b, [Math.abs(a - b), a + b + 10]), diffScore(d, a + b));
  }
  if (d === 4) {
    if (r < 0.4) {
      const y1 = ri(1, 5), j1 = ri(1, 9), y2 = ri(1, 3), j2 = ri(1, 9 - j1);
      const ty = y1 + y2;
      return makeQA(moneyStr(y1, j1) + " + " + y2 + " 元 = （　）",
        moneyStr(ty, j1), moneyWrongs(ty, j1), diffScore(d, j1));
    }
    if (r < 0.7) {
      const price = ri(3, 9);
      return arith("书包 " + price + " 元，付 10 元，找回（　）元", 10 - price,
        numCands(10 - price, [price, 10 + price]), diffScore(d, price));
    }
    const y = ri(1, 9), j = ri(1, 9);
    return arith(y + " 元 " + j + " 角 = （　）角", y * 10 + j,
      numCands(y * 10 + j, [j * 10 + y, y * 10]), diffScore(d, y));
  }
  // d === 5：带角的购物找零 / 合计
  if (r < 0.6) {
    const cost = ri(12, 48), pay = ri(Math.ceil((cost + 1) / 10), 6) * 10; // pay 20~60 角
    const change = pay - cost; // 2~48 角
    const cy = Math.floor(cost / 10), cj = cost % 10;
    const ay = Math.floor(change / 10), aj = change % 10;
    if (cj === 0 || aj === 0) {
      return arith("文具 " + cost + " 角，付 " + pay + " 角，找回（　）角", change,
        numCands(change, [cost, pay + cost]), diffScore(d, 9));
    }
    return makeQA("文具 " + moneyStr(cy, cj) + "，付 " + (pay / 10) + " 元，找回（　）",
      moneyStr(ay, aj), moneyWrongs(ay, aj), diffScore(d, 9));
  }
  const y1 = ri(1, 4), j1 = ri(1, 9), y2 = ri(1, 4), j2 = ri(1, 9);
  const tj = y1 * 10 + j1 + y2 * 10 + j2;
  const ty = Math.floor(tj / 10), rem = tj % 10;
  if (rem === 0) return arith(moneyStr(y1, j1) + " + " + moneyStr(y2, j2) + " = （　）角", tj,
    numCands(tj, [y1 * 10 + j1, y2 * 10 + j2]), diffScore(d, 8));
  return makeQA(moneyStr(y1, j1) + " + " + moneyStr(y2, j2) + " = （　）",
    moneyStr(ty, rem), moneyWrongs(ty, rem), diffScore(d, 9));
}

/* L7 一下：100 以内加减（不进位、不退位） */
function genL7(difficulty) {
  const d = normDiff(difficulty);
  const r = Math.random();
  if (d === 1 || (d === 2 && r < 0.45)) {
    const a = ri(1, 3 + d) * 10;
    const b = ri(1, Math.min(9 - a / 10, 4 + d)) * 10;
    if (Math.random() < 0.5) return arith(a + " + " + b + " = ？", a + b,
      numCands(a + b, [a - b, a + b + 10]), diffScore(d, (a + b) / 20));
    const big = Math.max(a, b), small = Math.min(a, b);
    return arith(big + " - " + small + " = ？", big - small,
      numCands(big - small, [big + small, Math.abs(big - small - 10)]), diffScore(d, big / 20));
  }
  if (d >= 4 && r < 0.25) {
    // 求未知数（不进位/不退位）
    const tens = ri(2, 6), ge = ri(1, 6);
    const n = tens * 10 + ge, m = ri(1, Math.min(3 + d, 9 - ge)); // 不进位
    if (Math.random() < 0.5) return arith(n + " + （　） = " + (n + m), m,
      numCands(m, [ge, m + 10]), diffScore(d, 8));
    const m2 = ri(1, ge); // 不退位
    return arith(n + " - （　） = " + (n - m2), m2,
      numCands(m2, [ge, m2 + 10]), diffScore(d, 8));
  }
  if (d === 5 && r < 0.5) {
    // 两步不进位/不退位
    const a = ri(2, 5) * 10 + ri(1, 4);
    const b = ri(1, Math.min(3, 9 - (a % 10))) * 10;    // 十位相加不进位
    const mid = a + b;                                  // <= 89
    const c = ri(1, Math.min(3, Math.floor(mid / 10))); // 减整十，不退位
    return arith(a + " + " + b + " - " + (c * 10) + " = ？", mid - c * 10,
      numCands(mid - c * 10, [mid, a - b]), diffScore(d, 9));
  }
  if (r < 0.55) {
    // 两位数 + 整十数（不进位）
    const a = ri(11, 78), maxT = Math.floor((99 - a) / 10);
    const b = ri(1, Math.max(1, Math.min(9 - Math.floor(a / 10), maxT))) * 10;
    if (a + b > 99) return genL7(d);
    return arith(a + " + " + b + " = ？", a + b,
      numCands(a + b, [a - b, a + b - 10]), diffScore(d, Math.floor((a + b) / 15)));
  }
  if (r < 0.78) {
    // 两位数 + 一位数（不进位）
    const ge = ri(1, 8), a = ri(2, 8) * 10 + ge, b = ri(1, 9 - ge);
    return arith(a + " + " + b + " = ？", a + b,
      numCands(a + b, [a - b, ge + b]), diffScore(d, Math.floor(a / 15)));
  }
  // 两位数 - 一位数（不退位）
  const ge = ri(2, 9), a = ri(2, 9) * 10 + ge, b = ri(1, ge);
  return arith(a + " - " + b + " = ？", a - b,
    numCands(a - b, [a + b, ge - b]), diffScore(d, Math.floor(a / 15)));
}

/* L8 二上：100 以内进位加、退位减 */
function genL8(difficulty) {
  const d = normDiff(difficulty);
  const r = Math.random();
  if (d === 1 || (d === 2 && r < 0.45)) {
    if (Math.random() < 0.5) {
      const tens = ri(2, 8), ge = ri(3, 9);
      const a = tens * 10 + ge, b = ri(10 - ge, 9); // 个位必进位，a+b <= 98
      const ans = a + b;
      return arith(a + " + " + b + " = ？", ans,
        numCands(ans, [ans - 10, a - b, tens * 10 + (ge + b) % 10]), diffScore(d, 5));
    }
    const tens = ri(2, 8), ge = ri(0, 4);
    const a = tens * 10 + ge, b = ri(ge + 1, 9); // 个位必退位
    const ans = a - b;
    return arith(a + " - " + b + " = ？", ans,
      numCands(ans, [ans + 10, a + b, ge + 10 - b]), diffScore(d, 5));
  }
  if (d === 5 && r < 0.22) {
    // 两步进位加 + 退位减，全程 100 以内
    const aT = ri(2, 4), aG = ri(2, 9), bT = ri(1, 2), bG = ri(10 - aG, 9);
    const a = aT * 10 + aG, b = bT * 10 + bG;
    const mid = a + b; // <= 78，必有进位
    const c = ri(11, mid - 1);
    return arith(a + " + " + b + " - " + c + " = ？", mid - c,
      numCands(mid - c, [mid, mid - c + 10, a + b + c]), diffScore(d, 9));
  }
  if (d >= 4 && r < 0.4) {
    // 进位加求未知加数
    const a = ri(23, 78), need = 10 - (a % 10), b = ri(need, 9);
    const sum = a + b; // <= 87，必有进位
    return arith(a + " + （　） = " + sum, b,
      numCands(b, [a % 10, b + 10, sum - 10]), diffScore(d, 8));
  }
  if (r < 0.5) {
    // 两位数进位加（和 <= 99）
    const aT = ri(2, 7), aG = ri(2, 9);
    const bT = ri(1, Math.min(8, 9 - aT)), bG = ri(10 - aG, 9);
    const a = aT * 10 + aG, b = bT * 10 + bG, ans = a + b;
    return arith(a + " + " + b + " = ？", ans,
      numCands(ans, [ans - 10, a - b, (aT + bT) * 10 + (aG + bG) % 10]),
      diffScore(d, Math.floor(ans / 15)));
  }
  // 两位数退位减（差 >= 1，且个位必退位）
  const aT = ri(3, 9), aG = ri(0, 7), bT = ri(1, aT - 1), bG = ri(aG + 1, 9);
  const a = aT * 10 + aG, b = bT * 10 + bG, ans = a - b;
  return arith(a + " - " + b + " = ？", ans,
    numCands(ans, [ans + 10, a + b, aG + 10 - bG]),
    diffScore(d, Math.floor(a / 15)));
}

/* L9 二上：表内乘法（九九乘法表） */
function genL9(difficulty) {
  const d = normDiff(difficulty);
  const maxF = [5, 6, 8, 9, 9][d - 1];
  if (d === 5 && Math.random() < 0.32) {
    const a = ri(2, 9), b = ri(2, 9), c = ri(2, 9), prod = a * b;
    if (Math.random() < 0.5 && prod > c) {
      return arith(a + " × " + b + " - " + c + " = ？", prod - c,
        numCands(prod - c, [prod, prod + c, a + b]), diffScore(d, 9));
    }
    return arith(a + " × " + b + " + " + c + " = ？", prod + c,
      numCands(prod + c, [prod, prod - c, a + b + c]), diffScore(d, 9));
  }
  const a = ri(2, maxF), b = ri(2, maxF), ans = a * b;
  return arith(a + " × " + b + " = ？", ans,
    numCands(ans, [ans + a, ans - b, a + b, ans + 10]),
    diffScore(d, Math.floor(ans / 10)));
}

/* L10 二上：长度单位（米、厘米） */
const LEN_ITEMS = [
  { q: "一支铅笔长约 18（　）", ans: "厘米", tier: 1 },
  { q: "一根跳绳长约 2（　）", ans: "米", tier: 1 },
  { q: "数学课本长约 26（　）", ans: "厘米", tier: 2 },
  { q: "课桌的高约 70（　）", ans: "厘米", tier: 2 },
  { q: "小明的身高约 120（　）", ans: "厘米", tier: 3 },
  { q: "教室的黑板长约 4（　）", ans: "米", tier: 3 },
  { q: "楼房的高约 20（　）", ans: "米", tier: 4 },
  { q: "操场跑道一圈约 200（　）", ans: "米", tier: 5 }
];
function genL10(difficulty) {
  const d = normDiff(difficulty);
  const r = Math.random();
  if (d === 1 && r < 0.6) {
    const m = ri(1, 3);
    if (Math.random() < 0.5) return arith(m + " 米 = （　）厘米", m * 100,
      numCands(m * 100, [m * 10, 100, m + 100]), diffScore(d, m + 1));
    return arith(m * 100 + " 厘米 = （　）米", m,
      numCands(m, [m * 10, 100, m + 1]), diffScore(d, m + 1));
  } else if (d >= 2 && r < 0.42) {
    const maxM = [1, 4, 6, 9, 9][d - 1];
    const m = ri(2, maxM);
    if (Math.random() < 0.5) return arith(m + " 米 = （　）厘米", m * 100,
      numCands(m * 100, [m * 10, m + 100, m * 100 + 100, 100]), diffScore(d, m));
    return arith(m * 100 + " 厘米 = （　）米", m,
      numCands(m, [m * 10, m + 1, 100]), diffScore(d, m));
  } else if (d >= 4 && r < 0.75) {
    const m = ri(1, Math.min(3, d - 2)), cm = ri(10, 90);
    if (Math.random() < 0.5) {
      return arith(m + " 米 " + cm + " 厘米 = （　）厘米", m * 100 + cm,
        numCands(m * 100 + cm, [m * 10 + cm, m * 100 - cm]), diffScore(d, 8));
    }
    const cut = ri(10, cm - 1);
    return arith(m + " 米 - " + cut + " 厘米 = （　）厘米", m * 100 - cut,
      numCands(m * 100 - cut, [m * 100 + cut, m * 10 - cut, m * 100 - cut + 10]),
      diffScore(d, 9));
  }
  const pool = LEN_ITEMS.filter(it => it.tier <= (d === 1 ? 2 : d));
  const it = pick(pool);
  const wrongs = it.ans === "米" ? ["厘米", "元", "千米"] : ["米", "角", "分"];
  return makeQA(it.q, it.ans, wrongs, diffScore(d, it.tier));
}

/* L11 二下：表内除法 */
function genL11(difficulty) {
  const d = normDiff(difficulty);
  const maxQ = [5, 6, 9, 9, 9][d - 1];
  const maxDiv = [4, 6, 8, 9, 9][d - 1];
  const r = Math.random();
  if (d >= 5 && r < 0.28) {
    const a = ri(2, 6), b = ri(2, 6), total = a * b;
    const divs = [2, 3, 4, 5, 6, 9].filter(x => total % x === 0);
    const c = pick(divs);
    if (c !== undefined) return arith(a + " × " + b + " ÷ " + c + " = ？", total / c,
      numCands(total / c, [total, a + b, c]), diffScore(d, 9));
  }
  if (d >= 4 && r < 0.62) {
    const q = ri(2, maxQ), div = ri(2, maxDiv), total = q * div;
    const obj = pick(["苹果", "糖果", "铅笔", "星星"]);
    const stem = Math.random() < 0.5
      ? "把 " + total + " 个" + obj + "平均分成 " + div + " 份，每份（　）个"
      : total + " 个" + obj + "，每 " + div + " 个一份，可分（　）份";
    return arith(stem, q, numCands(q, [div, total - q, q + 2]), diffScore(d, Math.floor(total / 10)));
  }
  const b = ri(2, maxDiv), q = ri(2, maxQ), total = b * q;
  if (Math.random() < 0.5) return arith(total + " ÷ " + b + " = ？", q,
    numCands(q, [b, total - q, q + 2]), diffScore(d, total % 10));
  return arith(total + " ÷ " + q + " = ？", b,
    numCands(b, [q, total - b, b + 2]), diffScore(d, total % 10));
}

/* L12 二下：混合运算 + 综合挑战 */
function genL12(difficulty) {
  const d = normDiff(difficulty);
  const maxF = [4, 5, 6, 7, 9][d - 1];
  const r = Math.random();
  if (d >= 4 && r < 0.22) {
    const gens = [genL3, genL5, genL7, genL8, genL9, genL11];
    return pick(gens)(d);
  }
  if (d >= 5 && r < 0.45) {
    const per = ri(3, 7), boxes = ri(3, 8), extra = ri(2, 9);
    const ans = per * boxes + extra; // <= 65
    return arith("每盒 " + per + " 个，买 " + boxes + " 盒，又送 " + extra + " 个，共（　）个",
      ans, numCands(ans, [per * boxes, per + boxes + extra, ans + 10]), diffScore(d, 9));
  }
  if (d >= 3 && r < 0.55) {
    // 带括号：(a + b) × c，结果 <= 99
    const a = ri(2, 5 + d), b = ri(2, 6);
    const c = ri(2, Math.max(2, Math.min(6, Math.floor(95 / (a + b)))));
    const ans = (a + b) * c;
    if (ans <= 99) return arith("(" + a + " + " + b + ") × " + c + " = ？", ans,
      numCands(ans, [a + b * c, a * c + b, ans - 10]), diffScore(d, Math.floor(ans / 15)));
  }
  if (d >= 3 && r < 0.78) {
    // 先乘除后加减（整除）
    const q = ri(2, 7), div = ri(2, 6), add = ri(2, 9), dividend = q * div;
    if (Math.random() < 0.5) return arith(dividend + " ÷ " + div + " + " + add + " = ？", q + add,
      numCands(q + add, [dividend + add, q * add, q + add + 10]), diffScore(d, q + add));
    const c = ri(2, 8), prod = q * c, sub = ri(1, prod - 1);
    return arith(q + " × " + c + " - " + sub + " = ？", prod - sub,
      numCands(prod - sub, [prod, q + c - sub, prod - sub + 10]), diffScore(d, prod));
  }
  const a = ri(2, maxF), b = ri(2, maxF), c = ri(1, 9);
  if (Math.random() < 0.5) return arith(a + " × " + b + " + " + c + " = ？", a * b + c,
    numCands(a * b + c, [a * b, a + b + c, a * b + c + 1]), diffScore(d, Math.floor(a * b / 10)));
  const prod = a * b, sub = ri(1, prod - 1);
  return arith(a + " × " + b + " - " + sub + " = ？", prod - sub,
    numCands(prod - sub, [prod, prod - sub - 1, a + b]), diffScore(d, Math.floor(prod / 10)));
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

/* ---------- 生成一关题目 ----------
 * 每调用一次都使用 Math.random 新鲜生成，不缓存；
 * 每题必经 validateQuestion，不合格立即丢弃重试，宁可降级也不返回坏题。 */
function buildQuestions(levelIdx, difficulty) {
  const idx = Number.isInteger(levelIdx) && LEVELS[levelIdx] ? levelIdx : 0;
  const lv = LEVELS[idx];
  const diff = normDiff(difficulty === undefined ? 1 : difficulty);
  const gen = lv.gen;
  const list = [];
  const seen = new Set();
  let guard = 0;
  const MAX_TRY = 3000;

  while (list.length < QUESTIONS_PER_LEVEL && guard < MAX_TRY) {
    guard++;
    let q = null;
    try { q = gen(diff); } catch (e) { q = null; }
    if (!validateQuestion(q)) {
      // 降级到本关入门档再试，绝不把坏题放入列表
      try { q = gen(1); } catch (e) { q = null; }
      if (!validateQuestion(q)) continue;
    }
    const stem = typeof q.q === "string" ? q.q : q.q.html;
    const key = stem + "|" + q.a[q.c];
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(q);
  }
  // 去重空间耗尽时，允许同题以不同选项顺序补位，但仍强制校验
  while (list.length < QUESTIONS_PER_LEVEL) {
    let q = null;
    for (let t = 0; t < 200 && !validateQuestion(q); t++) {
      try { q = gen(1); } catch (e) { q = null; }
    }
    if (!validateQuestion(q)) {
      const a = ri(1, 5), b = ri(1, 10 - a);
      q = arith(a + " + " + b + " = ？", a + b);
      if (q) Object.defineProperty(q, "_fallback", { value: true, enumerable: false });
    }
    if (!validateQuestion(q)) continue;
    list.push(q);
  }
  return list;
}
