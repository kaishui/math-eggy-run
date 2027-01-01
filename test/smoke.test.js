// 12 关题目生成器冒烟测试
const fs = require("fs");
const path = require("path");
let code = fs.readFileSync(path.join(__dirname, "../js/data.js"), "utf8");
// 去掉 "use strict" 无影响；把 LEVELS/buildQuestions 挂到 global 以便后续访问
code += "\nglobalThis.LEVELS = LEVELS; globalThis.buildQuestions = buildQuestions;";
(0, eval)(code);

for (let i = 0; i < LEVELS.length; i++) {
  const qs = buildQuestions(i);
  if (qs.length !== 10) throw new Error("L" + (i + 1) + " 题数不足: " + qs.length);
  qs.forEach((q, j) => {
    if (q.c < 0 || q.c > 2) throw new Error("L" + (i + 1) + " Q" + (j + 1) + " 正确项索引非法");
    if (new Set(q.a).size !== 3) throw new Error("L" + (i + 1) + " Q" + (j + 1) + " 选项重复: " + JSON.stringify(q.a));
  });
  console.log("L" + (i + 1) + " " + LEVELS[i].name + " ✓ 示例: " +
    (qs[0].q.html ? "[时钟题]" : qs[0].q) + " → " + JSON.stringify(qs[0].a) + " 正确: " + qs[0].a[qs[0].c]);
}
console.log("全部 12 关冒烟测试通过 ✅");
