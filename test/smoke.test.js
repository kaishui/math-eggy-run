// 12 关 × 5 难度 × 20 轮：题目生成器严格冒烟测试（1200 轮 / 12000 题）
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const code = fs.readFileSync(path.join(__dirname, "../js/data.js"), "utf8") +
  "\nglobalThis.LEVELS = LEVELS;" +
  " globalThis.QUESTIONS_PER_LEVEL = QUESTIONS_PER_LEVEL;" +
  " globalThis.DIFF_LABELS = DIFF_LABELS;" +
  " globalThis.buildQuestions = buildQuestions;" +
  " globalThis.validateQuestion = validateQuestion;" +
  " globalThis.LEN_ITEMS = LEN_ITEMS;";
const sandbox = { console, Math, JSON };
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: "js/data.js" });

const { LEVELS, QUESTIONS_PER_LEVEL, DIFF_LABELS, buildQuestions, validateQuestion, LEN_ITEMS } = sandbox;

function assert(cond, msg) { if (!cond) throw new Error(msg); }
function stemOf(q) { return typeof q.q === "string" ? q.q : q.q.html; }
function hasTags(s) { return /[<>]/.test(s); }
function money(y, j) { return j > 0 ? (y + " 元 " + j + " 角") : (y + " 元"); }

/* 独立复算题干，确认 c 指向真实正确项；任何未覆盖题干即判失败 */
function evalExpr(str) {
  const tokens = str.match(/\d+|[+\-×÷]/g);
  if (!tokens || tokens.length < 3) return null;
  const nums = [Number(tokens[0])], ops = [];
  for (let i = 1; i < tokens.length; i += 2) { ops.push(tokens[i]); nums.push(Number(tokens[i + 1])); }
  const vals = [nums[0]], syms = [];
  for (let i = 0; i < ops.length; i++) {
    if (ops[i] === "×" || ops[i] === "÷") {
      const prev = vals.pop();
      vals.push(ops[i] === "×" ? prev * nums[i + 1] : prev / nums[i + 1]);
    } else { syms.push(ops[i]); vals.push(nums[i + 1]); }
  }
  let res = vals[0];
  for (let k = 0; k < syms.length; k++) res = syms[k] === "+" ? res + vals[k + 1] : res - vals[k + 1];
  return res;
}
function clockExpected(html) {
  const hour = html.match(/<line x1="60" y1="60" x2="([\d.]+)" y2="([\d.]+)" stroke="#3d5a80" stroke-width="6"[^>]*>/);
  const min = html.match(/<line x1="60" y1="60" x2="([\d.]+)" y2="([\d.]+)" stroke="#e56a95" stroke-width="4"[^>]*>/);
  if (!hour || !min) return null;
  const angle = (x, y) => {
    let a = Math.atan2(Number(y) - 60, Number(x) - 60) * 180 / Math.PI + 90;
    return (a % 360 + 360) % 360;
  };
  const ma = angle(min[1], min[2]);
  if (Math.abs(ma) > 0.5 && Math.abs(ma - 180) > 0.5) return null;
  const half = ma > 90;
  const ha = angle(hour[1], hour[2]);
  const h = ((Math.round(ha / 30 - (half ? 0.5 : 0))) % 12 + 12) % 12 || 12;
  return half ? (h + "时半") : (h + "时");
}
function expectedAnswer(q) {
  const stem = stemOf(q);
  if (typeof q.q === "object") return clockExpected(stem);
  let m;
  if ((m = stem.match(/^(\d+(?: [+\-×÷] \d+)+) = ？$/))) return evalExpr(m[1]);
  if ((m = stem.match(/^\((\d+) \+ (\d+)\) × (\d+) = ？$/))) return (+m[1] + +m[2]) * +m[3];
  if ((m = stem.match(/^(\d+) ([+-]) （　） = (\d+)$/))) return m[2] === "+" ? +m[3] - +m[1] : +m[1] - +m[3];
  if ((m = stem.match(/^(\d+) 元 = （　）角$/))) return +m[1] * 10;
  if ((m = stem.match(/^(\d+) 米 = （　）厘米$/))) return +m[1] * 100;
  if ((m = stem.match(/^(\d+) 厘米 = （　）米$/))) return +m[1] / 100;
  if ((m = stem.match(/^(\d+) 角 = （　）$/))) return money(Math.floor(+m[1] / 10), +m[1] % 10);
  if ((m = stem.match(/^(\d+) 元 (\d+) 角 = （　）角$/))) return +m[1] * 10 + +m[2];
  if ((m = stem.match(/^(?:橡皮|本子) (\d+) 元，(?:尺子|笔) (\d+) 元，一共（　）元$/))) return +m[1] + +m[2];
  if ((m = stem.match(/^(?:文具|笔) (\d+) 角，付 (?:1 元|(\d+) 角)，(?:应)?找回（　）角$/))) return (+m[2] || 10) - +m[1];
  if ((m = stem.match(/^书包 (\d+) 元，付 (\d+) 元，找回（　）元$/))) return +m[2] - +m[1];
  if ((m = stem.match(/^(\d+) 元 (\d+) 角 \+ (\d+) 元 = （　）$/))) return money(+m[1] + +m[3], +m[2]);
  if ((m = stem.match(/^文具 (\d+) 元 (\d+) 角，付 (\d+) 元，找回（　）$/))) {
    const t = +m[3] * 10 - (+m[1] * 10 + +m[2]);
    return money(Math.floor(t / 10), t % 10);
  }
  if ((m = stem.match(/^(\d+) 元 (\d+) 角 \+ (\d+) 元 (\d+) 角 = （　）(?:角)?$/))) {
    const t = +m[1] * 10 + +m[2] + +m[3] * 10 + +m[4];
    return stem.endsWith("）角") ? t : money(Math.floor(t / 10), t % 10);
  }
  if ((m = stem.match(/^(\d+) 米 (\d+) 厘米 = （　）厘米$/))) return +m[1] * 100 + +m[2];
  if ((m = stem.match(/^(\d+) 米 - (\d+) 厘米 = （　）厘米$/))) return +m[1] * 100 - +m[2];
  const item = LEN_ITEMS.find(it => it.q === stem);
  if (item) return item.ans;
  if ((m = stem.match(/^把 (\d+) 个(?:苹果|糖果|铅笔|星星)平均分成 (\d+) 份，每份（　）个$/))) return +m[1] / +m[2];
  if ((m = stem.match(/^(\d+) 个(?:苹果|糖果|铅笔|星星)，每 (\d+) 个一份，可分（　）份$/))) return +m[1] / +m[2];
  if ((m = stem.match(/^每盒 (\d+) 个，买 (\d+) 盒，又送 (\d+) 个，共（　）个$/))) return +m[1] * +m[2] + +m[3];
  return null;
}
function maxOperand(stem) {
  const nums = stem.match(/\d+/g);
  return nums ? Math.max(...nums.map(Number)) : 0;
}

/* 契约检查 */
assert(LEVELS.length === 12, "LEVELS 必须为 12 关");
assert(QUESTIONS_PER_LEVEL === 10, "QUESTIONS_PER_LEVEL 必须为 10");
assert(DIFF_LABELS.length === 5, "DIFF_LABELS 必须为 5 项");
assert(typeof buildQuestions === "function" && typeof validateQuestion === "function", "缺少全局函数");
LEVELS.forEach((lv, i) => {
  ["name", "grade", "topic", "boss", "tip", "gen"].forEach(k =>
    assert(lv[k] !== undefined, "L" + (i + 1) + " 缺少字段 " + k));
  assert(typeof lv.gen === "function", "L" + (i + 1) + " gen 不是函数");
});

const ROUNDS = 20, DIFFS = 5;
const scoreSum = Array.from({ length: 12 }, () => new Array(DIFFS).fill(0));
const operandSum = Array.from({ length: 12 }, () => new Array(DIFFS).fill(0));
let totalQuestions = 0, totalRounds = 0, randomnessChecks = 0, dedupChecks = 0;

for (let i = 0; i < LEVELS.length; i++) {
  for (let d = 1; d <= DIFFS; d++) {
    let prevSignature = null;
    for (let round = 0; round < ROUNDS; round++) {
      const tag = "L" + (i + 1) + " D" + d + " R" + (round + 1);
      const qs = buildQuestions(i, d);
      assert(Array.isArray(qs) && qs.length === QUESTIONS_PER_LEVEL, tag + " 题数应为 10，实际 " + (qs && qs.length));
      const signature = JSON.stringify(qs.map(q => [stemOf(q), q.a, q.c]));
      assert(Object.keys(qs[0]).sort().join(",") === "a,c,q", tag + " 题目字段不符合 {q,a,c}");
      const seenStems = new Set();
      qs.forEach((q, j) => {
        const qt = tag + " Q" + (j + 1);
        assert(validateQuestion(q) === true, qt + " validateQuestion 未通过: " + JSON.stringify(q));
        assert(!q._fallback, qt + " 触发了兜底题");
        assert(Array.isArray(q.a) && q.a.length === 3, qt + " 选项数不为 3");
        assert(new Set(q.a).size === 3, qt + " 选项重复: " + JSON.stringify(q.a));
        assert(q.a.every(s => typeof s === "string" && s.trim().length > 0 && s.length <= 10 && !hasTags(s)),
          qt + " 选项含空值/标签/过长: " + JSON.stringify(q.a));
        assert(Number.isInteger(q.c) && q.c >= 0 && q.c <= 2, qt + " c 非法: " + q.c);
        const exp = expectedAnswer(q);
        assert(exp !== null, qt + " 测试无法复算题干: " + stemOf(q));
        assert(Number(exp) >= 0 || typeof exp === "string", qt + " 答案非负性失败: " + exp);
        assert(q.a[q.c] === String(exp) && q.a[q.c] === q._answer,
          qt + " 正确项算错，应为 " + exp + "，实际 " + q.a[q.c] + " | " + stemOf(q));
        seenStems.add(stemOf(q));
        scoreSum[i][d - 1] += q._score || 0;
        operandSum[i][d - 1] += maxOperand(stemOf(q));
        totalQuestions++;
      });
      assert(seenStems.size === QUESTIONS_PER_LEVEL, tag + " 一关内出现重复题干: " + seenStems.size);
      dedupChecks++;
      if (round === 1) {
        assert(signature !== prevSignature, tag + " 同关连续两次生成完全相同（未随机）");
        randomnessChecks++;
      }
      prevSignature = signature;
      totalRounds++;
    }
  }
}

/* 难度单调性：12 关 5 档平均难度分严格递增；9 个数值类关卡题干数值规模上升 */
for (let i = 0; i < LEVELS.length; i++) {
  for (let d = 1; d < DIFFS; d++) {
    assert(scoreSum[i][d] > scoreSum[i][d - 1],
      "L" + (i + 1) + " 难度不单调: D" + d + "=" + scoreSum[i][d - 1] + " -> D" + (d + 1) + "=" + scoreSum[i][d]);
  }
}
[0, 1, 2, 4, 6, 7, 8, 10, 11].forEach(i => {
  assert(operandSum[i][4] > operandSum[i][0],
    "L" + (i + 1) + " 高难度数值规模未提升: D1=" + operandSum[i][0] + " D5=" + operandSum[i][4]);
});

console.log("✅ 冒烟测试全部通过");
console.log("   关卡 " + LEVELS.length + " × 难度 " + DIFFS + " × 轮次 " + ROUNDS +
  " = " + totalRounds + " 轮，共 " + totalQuestions + " 题；validateQuestion / 3 互异选项 / 正确答案复算全部通过");
console.log("   随机性 " + randomnessChecks + " 组、关内去重 " + dedupChecks + " 组：通过");
console.log("   难度单调性 12 关 × 5 档 + 9 关数值规模抽样：通过");
