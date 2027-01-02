"use strict";
/* 全 12 关 Chrome 端到端测试（无第三方依赖，Node 22 原生 WebSocket + CDP） */
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9333;
const USER_DIR = "/tmp/math-eggy-e2e-" + process.pid;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let chrome = null;
function launchChrome() {
  chrome = spawn(CHROME, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    "--remote-debugging-port=" + PORT,
    "--user-data-dir=" + USER_DIR,
    "--window-size=1200,900",
    "about:blank"
  ], { stdio: "ignore" });
}

async function getWsUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch("http://127.0.0.1:" + PORT + "/json/list");
      const list = await res.json();
      const page = list.find(t => t.type === "page");
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch (e) { /* wait */ }
    await sleep(200);
  }
  throw new Error("Chrome CDP 未就绪");
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiters = new Map(); this.errors = []; }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const c = new CDP(ws);
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && c.waiters.has(m.id)) {
        const { res, rej } = c.waiters.get(m.id);
        c.waiters.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      } else if (m.method === "Runtime.exceptionThrown") {
        c.errors.push("Runtime异常: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      } else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") {
        c.errors.push("Console错误: " + m.params.entry.text);
      }
    };
    await c.send("Runtime.enable");
    await c.send("Log.enable");
    await c.send("Page.enable");
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.waiters.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send("Runtime.evaluate", {
      expression: expr, awaitPromise: true, returnByValue: true
    });
    if (r.exceptionDetails) throw new Error("页面执行异常: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
}

async function main() {
  launchChrome();
  const wsUrl = await getWsUrl();
  const c = await CDP.connect(wsUrl);
  const fileUrl = "file://" + path.join(ROOT, "index.html");

  // 预置全通关存档，使 12 关全部可进入
  await c.send("Page.navigate", { url: fileUrl });
  await sleep(600);
  await c.eval(`localStorage.setItem('gzMathEggySave.v1', JSON.stringify({
    coins: 999, stars: ${JSON.stringify(Object.fromEntries(Array.from({length:12},(_,i)=>[i,3])))},
    skins: ["knight","gunner","mage","assassin","swordsman","king"], skin: "knight", sound: false
  }));`);
  await c.send("Page.navigate", { url: fileUrl });
  await sleep(800);

  const pre = await c.eval(`({
    levels: typeof LEVELS !== 'undefined' ? LEVELS.length : -1,
    build: typeof buildQuestions,
    ai: typeof window.AIEngine,
    debug: typeof window.__GAME_DEBUG__
  })`);
  console.log("页面加载:", JSON.stringify(pre));
  if (pre.levels !== 12) throw new Error("LEVELS 数量不是 12");

  let totalQ = 0, failed = [];
  for (let lv = 0; lv < 12; lv++) {
    const name = await c.eval(`LEVELS[${lv}].name`);
    // 进入关卡介绍页并出征
    await c.eval(`openIntro(${lv}); document.getElementById('btn-start-level').click();`);
    // 等待异步出题完成，进入 play 页面
    let ready = false;
    for (let k = 0; k < 80; k++) {
      await sleep(120);
      const st = await c.eval(`({
        playing: document.getElementById('screen-play').style.display === 'flex',
        loading: !!document.getElementById('loading-mask') && document.getElementById('loading-mask').style.display !== 'none',
        debug: typeof window.__GAME_DEBUG__ === 'function' ? window.__GAME_DEBUG__() : null
      })`);
      if (st.playing && st.debug && st.debug.options && st.debug.options.length === 3) { ready = true; break; }
    }
    if (!ready) {
      const diag = await c.eval(`({
        screen: ['screen-home','screen-map','screen-intro','screen-play','screen-result'].map(id=>id+':'+document.getElementById(id).style.display),
        loading: document.getElementById('loading-mask')?.style.display,
        debug: typeof window.__GAME_DEBUG__ === 'function' ? window.__GAME_DEBUG__() : null,
        hint: document.getElementById('loading-text')?.textContent
      })`);
      failed.push(`第${lv+1}关(${name}) 未能出题: ${JSON.stringify(diag)}`);
      console.log(`❌ 第${lv+1}关 ${name}: 未出题`);
      await c.eval(`if(typeof P!=='undefined')P=null; showScreen('screen-map');`);
      continue;
    }

    let qCount = 0, badQ = [];
    for (let step = 0; step < 12; step++) {
      // 等待当前题处于 run 阶段
      let st = null;
      for (let k = 0; k < 120; k++) {
        st = await c.eval(`typeof window.__GAME_DEBUG__ === 'function' ? window.__GAME_DEBUG__() : null`);
        if (!st) break;
        if (st.phase === "run") break;
        if (st.phase === "done") break;
        await sleep(80);
      }
      if (!st || st.phase === "done") break;
      if (st.phase !== "run") { badQ.push(`step${step} phase=${st.phase}`); break; }
      qCount++; totalQ++;
      const opts = st.options || [];
      const qText = String((st.question && st.question.html) || st.question || "");
      if (opts.length !== 3 || opts.some(o => o === undefined || o === null || String(o).trim() === "")) {
        badQ.push(`第${qCount}题选项异常: ${JSON.stringify(opts)}`);
      } else if (new Set(opts.map(String)).size !== 3) {
        badQ.push(`第${qCount}题选项重复: ${JSON.stringify(opts)}`);
      }
      if (!qText.trim()) badQ.push(`第${qCount}题题干为空`);
      if (!(st.correct >= 0 && st.correct < 3)) badQ.push(`第${qCount}题正确下标异常: ${st.correct}`);
      if (badQ.length) break;
      // 用键盘答题，确保答案泡泡与输入一致
      await c.eval(`document.dispatchEvent(new KeyboardEvent('keydown',{key:String(${st.correct}+1),bubbles:true}));`);
      await sleep(120);
    }
    if (badQ.length) failed.push(`第${lv+1}关(${name}): ${badQ.join("; ")}`);
    console.log(`${badQ.length ? "❌" : "✅"} 第${String(lv+1).padStart(2)}关 ${name}: 检查 ${qCount} 题${badQ.length ? " · " + badQ[0] : ""}`);
    // 回到地图，准备下一关
    await c.eval(`if(typeof P!=='undefined')P=null; showScreen('screen-map');`);
  }

  console.log("---- 汇总 ----");
  console.log("总检查题数:", totalQ, " | 异常关卡:", failed.length, " | 页面错误:", c.errors.length);
  if (c.errors.length) console.log("页面错误明细:\n" + c.errors.slice(0, 10).join("\n"));
  if (failed.length) console.log("失败明细:\n" + failed.join("\n"));
  c.ws.close();
  chrome.kill();
  try { fs.rmSync(USER_DIR, { recursive: true, force: true }); } catch (e) {}
  if (failed.length || c.errors.length) process.exit(1);
}

main().catch(e => {
  console.error("E2E 失败:", e);
  if (chrome) chrome.kill();
  process.exit(1);
});
