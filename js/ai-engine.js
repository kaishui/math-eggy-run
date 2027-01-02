"use strict";
/* ============================================================
 * 数学蛋仔大冒险 · 自适应出题与教学评测引擎
 * 优先使用 WorkBuddy Cloud 免密钥 LLM（需配置 WORKBUDDY_CLOUD_CONFIG）；
 * 未配置 / 超时 / 校验不通过时自动回退本地确定性教学引擎，保证游戏可玩。
 * ============================================================ */
(function (global) {
  "use strict";

  const LLM_TIMEOUT = 8000;      // 8 秒超时自动回退
  const CALL_INTERVAL = 3000;    // 同一关 3 秒内不重复请求 LLM
  const lastLLMCall = Object.create(null);
  let cloudClient = null;
  let cloudClientKey = "";

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function cloudConfig() {
    const c = global.WORKBUDDY_CLOUD_CONFIG;
    if (!c || !c.endpoint || !c.publishableKey) return null;
    return c;
  }

  function getCloud() {
    const cfg = cloudConfig();
    if (!cfg || !global.WorkBuddyCloud || typeof global.WorkBuddyCloud.createWorkBuddyCloud !== "function") return null;
    const key = cfg.endpoint + "|" + cfg.publishableKey;
    if (!cloudClient || cloudClientKey !== key) {
      try {
        cloudClient = global.WorkBuddyCloud.createWorkBuddyCloud({
          endpoint: cfg.endpoint,
          publishableKey: cfg.publishableKey
        });
        cloudClientKey = key;
      } catch (e) {
        cloudClient = null;
      }
    }
    return cloudClient;
  }

  function isCloudEnabled() { return !!getCloud(); }

  function allowLLM(levelIdx) {
    const k = String(levelIdx);
    const now = Date.now();
    if (lastLLMCall[k] && now - lastLLMCall[k] < CALL_INTERVAL) return false;
    lastLLMCall[k] = now;
    return true;
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      let settled = false;
      const timer = setTimeout(function () {
        if (!settled) { settled = true; reject(new Error("LLM timeout")); }
      }, ms);
      Promise.resolve(promise).then(
        function (v) { if (!settled) { settled = true; clearTimeout(timer); resolve(v); } },
        function (e) { if (!settled) { settled = true; clearTimeout(timer); reject(e); } }
      );
    });
  }

  function extractJSON(text) {
    if (typeof text !== "string") throw new Error("empty LLM output");
    let s = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    const firstObj = s.indexOf("{"), firstArr = s.indexOf("[");
    let start = firstObj, end = s.lastIndexOf("}");
    if (firstArr >= 0 && (firstObj < 0 || firstArr < firstObj)) { start = firstArr; end = s.lastIndexOf("]"); }
    if (start < 0 || end <= start) throw new Error("no JSON in LLM output");
    return JSON.parse(s.slice(start, end + 1));
  }

  /* 从 models.list() 动态取第一个可用模型，绝不写死模型 id */
  async function pickModel(cloud) {
    const res = await cloud.llm.models.list();
    const arr = Array.isArray(res) ? res : (res && Array.isArray(res.data) ? res.data : []);
    for (let i = 0; i < arr.length; i++) {
      const m = arr[i];
      if (m && typeof m.id === "string" && m.id && m.disabled !== true) return m.id;
    }
    throw new Error("no enabled model");
  }

  async function chatJSON(cloud, system, user) {
    const model = await pickModel(cloud);
    const result = await cloud.llm.chat.completions.create({
      model: model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user }
      ],
      stream: true,
      response_format: { type: "json_object" },
      temperature: 0.9
    });
    let text = "";
    if (result && typeof result[Symbol.asyncIterator] === "function") {
      for await (const chunk of result) {
        const choice = chunk && chunk.choices && chunk.choices[0];
        const delta = choice && (choice.delta || choice.message);
        if (!delta) continue;
        if (typeof delta.content === "string") text += delta.content;
        else if (Array.isArray(delta.content)) {
          text += delta.content.map(function (p) {
            return typeof p === "string" ? p : (p && typeof p.text === "string" ? p.text : "");
          }).join("");
        }
      }
    } else if (result && result.choices && result.choices[0]) {
      const c = result.choices[0].message || result.choices[0].delta;
      if (c && typeof c.content === "string") text += c.content;
    }
    return extractJSON(text);
  }

  function validQuestion(q) {
    if (!q || typeof q !== "object") return false;
    const stem = typeof q.q === "string" ? q.q : (q.q && typeof q.q.html === "string" ? q.q.html : "");
    if (!stem.trim()) return false;
    if (!Array.isArray(q.a) || q.a.length !== 3) return false;
    const a = q.a.map(function (x) { return x == null ? "" : String(x); });
    if (a.some(function (x) { return !x.trim(); })) return false;
    if (new Set(a).size !== 3) return false;
    if (!Number.isInteger(q.c) || q.c < 0 || q.c > 2) return false;
    if (typeof validateQuestion === "function") {
      try { if (!validateQuestion(q)) return false; } catch (e) { return false; }
    }
    return true;
  }

  function normalizeQuestion(q) {
    return {
      q: (typeof q.q === "string" || (q.q && typeof q.q.html === "string")) ? q.q : String(q.q || "3 + 4 = ？"),
      a: q.a.map(function (x) { return String(x); }),
      c: q.c
    };
  }

  function diffName(d) {
    const labels = (typeof DIFF_LABELS !== "undefined" && Array.isArray(DIFF_LABELS)) ? DIFF_LABELS : [];
    const raw = String(labels[d - 1] || ("难度 " + d)).replace(/^Lv\.?\s*\d+\s*/i, "");
    return "Lv." + d + " " + raw;
  }

  async function generateQuestions(levelIdx, difficulty, fallbackFn) {
    const diff = clamp(Number(difficulty) || 1, 1, 5);
    const fallback = function () {
      try {
        const r = typeof fallbackFn === "function" ? fallbackFn() : [];
        return (Array.isArray(r) ? r : []).filter(validQuestion).map(normalizeQuestion);
      } catch (e) { return []; }
    };
    const count = (typeof QUESTIONS_PER_LEVEL !== "undefined" && Number(QUESTIONS_PER_LEVEL)) || 10;
    const cloud = getCloud();
    if (!cloud || !allowLLM(levelIdx)) return fallback();

    const lv = (typeof LEVELS !== "undefined" && LEVELS[levelIdx]) ? LEVELS[levelIdx] :
      { name: "数学闯关", grade: "小学", topic: "基础口算", tip: "认真计算" };
    const system =
      "你是广州市小学一二年级数学教研老师，为王者峡谷风格的数学闯关游戏出题。" +
      "必须只输出一个合法 JSON 对象，格式：{\"questions\":[{\"q\":\"题干\",\"a\":[\"选项1\",\"选项2\",\"选项3\"],\"c\":0}]}。" +
      "每题 q 为字符串，a 为长度恰好 3 且互不相同、非空的字符串选项，c 为 0/1/2 的正确项下标。" +
      "题目必须是适合小学生口算的纯文本算式或文字题，不要幻觉、不要解析、不要 Markdown，也不要包含答案提示。";
    const user =
      "关卡：" + (levelIdx + 1) + " " + lv.name + "（" + lv.grade + "）\n" +
      "知识点：" + lv.topic + "\n教学提示：" + (lv.tip || "") + "\n" +
      "难度：" + diffName(diff) + "（1 最简单，5 最有挑战）\n" +
      "请生成 " + count + " 道互不重复、难度匹配的题目，严格符合 JSON 结构。";

    try {
      const data = await withTimeout(chatJSON(cloud, system, user), LLM_TIMEOUT);
      const list = Array.isArray(data) ? data : (data && Array.isArray(data.questions) ? data.questions : null);
      if (!list || list.length !== count || !list.every(validQuestion)) return fallback();
      return list.map(normalizeQuestion);
    } catch (e) {
      return fallback();
    }
  }

  /* ---------- 本地教学评测引擎（确定性、可复现） ---------- */
  function analyzeWrongs(wrongList, topic) {
    const arr = Array.isArray(wrongList) ? wrongList : [];
    const text = arr.map(function (w) {
      if (typeof w === "string") return w;
      if (w && typeof w === "object") return String(w.q || w.question || w.answer || "");
      return "";
    }).join(" ");
    if (/钟表|整时|半时|svg|<line/i.test(text + " " + String(topic || ""))) {
      return "看钟表要先认清分针（12 是整时、6 是半时），再读时针走过的数字";
    }
    if (/×|÷|乘法|除法/.test(text + " " + String(topic || ""))) {
      return "乘法口诀还要再熟一熟，先想口诀再定位答案";
    }
    if (/元|角|厘米|米|长度|人民币/.test(text + " " + String(topic || ""))) {
      return "单位换算要先记清进率：1 元 = 10 角，1 米 = 100 厘米";
    }
    if (/\+/.test(text) && /进位|凑十/.test(String(topic || ""))) {
      return "凑十法已掌握，可增加进位加法的混合练习";
    }
    if (/-/.test(text)) {
      return "退位减可以用破十法：先减 10，再把多减的部分补回来";
    }
    return "建议读题后先列式再核对三个选项，别急着点泡泡";
  }

  function localEvaluate(stats) {
    const s = stats || {};
    const total = Math.max(1, Number(s.total) || 10);
    const correct = clamp(Number(s.correct) || 0, 0, total);
    const diff = clamp(Number(s.difficulty) || 1, 1, 5);
    const avgSeconds = Math.max(0, Number(s.avgSeconds) || 0);
    const fail = !!s.fail;
    const accuracy = correct / total;
    const pct = Math.round(accuracy * 100);

    let score = Math.round(accuracy * 80 + clamp((8.5 - avgSeconds) * 3, 0, 15) +
      (fail ? 0 : clamp((Number(s.heartsLeft) || 0) * 2, 0, 5)));
    score = clamp(score, 0, 100);

    let rating;
    if (fail) rating = "D";
    else if (accuracy === 1 && avgSeconds <= 5.5) rating = "S";
    else if (accuracy >= 0.9) rating = "A";
    else if (accuracy >= 0.8) rating = "B";
    else if (accuracy >= 0.6) rating = "C";
    else rating = "D";

    let nextDiff = diff;
    if (fail || accuracy < 0.8) nextDiff = clamp(diff - 1, 1, 5);
    else if (accuracy === 1 && avgSeconds <= 5.5) nextDiff = clamp(diff + 1, 1, 5);

    const tip = analyzeWrongs(s.wrongList, s.topic);
    let comment;
    if (fail) {
      comment = "这局遇到一点挫折，" + tip + "；下一轮先降一档难度，把基础练稳。";
    } else if (accuracy === 1 && avgSeconds <= 5.5) {
      comment = "全部答对且反应很快！" + (s.topic || "本关知识点") + "掌握得很扎实，下一轮提升难度继续挑战。";
    } else if (accuracy >= 0.8) {
      const advice = tip.replace("可增加", "下一轮增加");
      comment = "正确率 " + pct + "，" + (s.topic || "本关知识点") + "基础不错；" + advice +
        (/下一轮/.test(advice) ? "" : "，下一轮保持当前难度巩固提升。");
    } else {
      comment = "正确率 " + pct + "，" + tip + "；下一轮降低难度，先把基础打牢。";
    }
    const arrow = nextDiff > diff ? "↑" : (nextDiff < diff ? "↓" : "＝");
    const detail = "评级 " + rating + " · 得分 " + score + " · 平均用时 " + avgSeconds.toFixed(1) +
      " 秒 · 难度 " + diffName(diff) + " " + arrow + " " + diffName(nextDiff);
    return { rating: rating, score: score, comment: comment, nextDiff: nextDiff, detail: detail };
  }

  async function evaluateRound(stats) {
    const s = stats || {};
    const cloud = getCloud();
    if (!cloud || !allowLLM(s.levelIdx || 0)) return localEvaluate(s);

    const system =
      "你是小学一二年级数学教学评测专家。根据学生的闯关数据给出鼓励性、可操作的中文评语，并建议下一轮难度。" +
      "必须只输出合法 JSON：{\"rating\":\"S|A|B|C|D\",\"score\":0到100的整数,\"comment\":\"中文评语\",\"nextDiff\":1到5的整数,\"detail\":\"中文简析\"}。" +
      "难度升级规则：全对且平均用时不超过 5.5 秒才 +1；正确率 >= 80% 保持；正确率 < 80% 或失败则 -1（范围 1~5）。" +
      "评语不超过 60 字，先肯定再给一条具体建议，不要 Markdown、不要额外文字。";
    const wrongList = Array.isArray(s.wrongList) ? s.wrongList.slice(0, 6) : [];
    const user = JSON.stringify({
      levelIdx: s.levelIdx, levelName: s.levelName, topic: s.topic,
      difficulty: clamp(Number(s.difficulty) || 1, 1, 5),
      total: s.total, correct: s.correct, wrongs: s.wrongs,
      avgSeconds: Number(s.avgSeconds || 0), heartsLeft: s.heartsLeft,
      fail: !!s.fail, wrongList: wrongList
    });

    try {
      const d = await withTimeout(chatJSON(cloud, system, user), LLM_TIMEOUT);
      const rating = typeof d.rating === "string" && "SABCD".includes(d.rating.toUpperCase()) ? d.rating.toUpperCase() : null;
      const score = Number(d.score);
      const comment = typeof d.comment === "string" ? d.comment.trim() : "";
      const nextDiff = Number(d.nextDiff);
      if (!rating || !Number.isInteger(score) || score < 0 || score > 100 || !comment ||
          !Number.isInteger(nextDiff) || nextDiff < 1 || nextDiff > 5) return localEvaluate(s);
      const detail = typeof d.detail === "string" && d.detail.trim() ? d.detail.trim() :
        "评级 " + rating + " · 得分 " + score + " · 下一轮难度 " + diffName(nextDiff);
      return { rating: rating, score: score, comment: comment, nextDiff: nextDiff, detail: detail };
    } catch (e) {
      return localEvaluate(s);
    }
  }

  global.AIEngine = {
    generateQuestions: generateQuestions,
    evaluateRound: evaluateRound,
    localEvaluate: localEvaluate,
    isCloudEnabled: isCloudEnabled
  };
})(window);
