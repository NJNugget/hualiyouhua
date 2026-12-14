import { chromium, webkit } from "playwright";
import { createServer } from "vite";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

mkdirSync(".artifacts", { recursive: true });
const url = pathToFileURL(resolve("dist/话里有话.html")).href;
const server = await createServer({
  define: { "import.meta.env.VITE_FEEDBACK": '"/mock"' },
  server: { host: "127.0.0.1", port: 5151, strictPort: true },
});
await server.listen();

try {
  for (const engine of [chromium, webkit]) {
    const name = engine.name();
    const b = await engine.launch();
    try {
      const p = await b.newPage({
        viewport: { width: 390, height: 844 },
        offline: name === "chromium",
      });
      p.on("pageerror", (err) => console.error(err));
      p.setDefaultTimeout(4000);
      const btn = (t) =>
        p.getByRole("button", { name: t, exact: true }).click();
      const capture = async (t) => {
        await p.waitForTimeout(320);
        await p.screenshot({
          path: ".artifacts/" + name + t + ".png",
          fullPage: true,
        });
      };
      const fits = async () =>
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      const requests = [];
      p.on("request", (r) => {
        if (/^https?:/.test(r.url())) requests.push(r.url());
      });
      await p.route("**/*", (route) =>
        /^https?:/.test(route.request().url())
          ? route.abort()
          : route.continue(),
      );
      await p.goto(url);
      await capture("home");
      for (const width of [320, 360, 430, 760, 1280]) {
        await p.setViewportSize({ width, height: 840 });
        await fits();
        if (width === 1280) await capture("desktop");
      }
      await p.setViewportSize({ width: 390, height: 844 });
      await btn("随机抽一篇");
      for (let j = 0; j < 4; j++) {
        // Step 0: pick expected goal before Q1
        await fits();
        if (!j) await capture("goal");
        await p.locator(".choices.goals button").first().click();

        for (let i = 0; i < 5; i++) {
          await fits();
          if (!j && i === 2) {
            // Capture spoken reply + StepNote score feedback
            await p.locator(".stepNote").waitFor();
            await capture("question");
            await p.reload();
            await btn("接着读");
            await p.locator(".stepNote").waitFor();
          }
          await p.locator(".choices button").first().click();
        }
        // End screen: highlighted verdict, gains/risks, ledger, alternative
        await p.locator(".outcome .highlight").waitFor();
        await p.locator(".futureCard.gain").waitFor();
        await p.locator(".futureCard.risk").waitFor();
        await fits();
        if (!j) {
          await p.locator(".compare summary").click();
          await p.locator(".altButtons button").first().click();
          await p.locator(".altResult").waitFor();
          await capture("outcome");
        }
        await btn("没说出口的话");
        if (!j) await capture("voices");
        await p.locator(".tabs button").last().click();
        await btn("看逐句解析");
        if (!j) await capture("analysis");
        await btn(j === 3 ? "查看阶段报告" : "再抽一篇");
      }
      await p.locator(".stage").waitFor();
      await capture("report");
      await fits();
      await btn("回首页");
      await btn("历史与报告");
      assert.equal(await p.locator(".line").count(), 5);
      await p.locator(".line").last().click();
      await p.locator(".outcome .highlight").waitFor();
      await btn("没说出口的话");
      await btn("看逐句解析");
      await btn("换个回答");
      // Replay starts from GoalPicker again
      await p.locator(".choices.goals button").last().click();
      for (let i = 0; i < 5; i++)
        await p.locator(".choices button").last().click();
      await p.locator(".outcome .highlight").waitFor();
      await btn("返回");
      await btn("历史与报告");
      assert.equal(await p.locator(".line").count(), 5);
      assert.deepEqual(requests, []);

      // Debug mode: inspect upgraded Haoran (#12) multi-stakeholder flow + #31 extras
      await p.goto("about:blank");
      await p.goto(url + "#debug");
      await p.getByLabel("指定故事").selectOption("12");
      await p.getByText("跳至 0 · 选择本篇期待").click();
      await p.locator(".stakesBox").waitFor();
      await fits();
      if (name === "chromium") await capture("haoran-goal");
      await p.locator(".choices.goals button").nth(1).click();
      for (let i = 0; i < 5; i++)
        await p.locator(".choices button").first().click();
      await p.locator(".realityCard").waitFor();
      await fits();
      if (name === "chromium") await capture("haoran-outcome");
      await btn("返回");
      await p.getByLabel("指定故事").selectOption("31");
      await p.getByLabel("本篇期待").selectOption("2");
      await p.getByText("跳至 4", { exact: false }).click();
      await p.locator(".choices button").first().click();
      await p.locator(".choices button").first().click();
      await p.locator(".outcome .highlight").waitFor();
      await btn("没说出口的话");
      await btn("妻子");
      await btn("小雨");
      console.log(name, "offline, goal, scores, stage, replay, debug OK");

      // Feedback opt-in/opt-out/failure tests
      await p.unrouteAll();
      await p.context().setOffline(false);
      const sent = [];
      await p.route("**/mock", (route) => {
        sent.push(route.request().postDataJSON());
        return route.fulfill({
          status: sent.length === 3 ? 503 : 200,
          json: { ok: true },
        });
      });
      await p.goto("http://127.0.0.1:5151/");
      const pickGoal = async () => {
        await p.locator(".choices.goals button").first().click();
      };
      const answer = async (count = 5) => {
        for (let i = 0; i < count; i++)
          await p.locator(".choices button").first().click();
      };
      await btn("随机抽一篇");
      await btn("仅在本机体验");
      await pickGoal();
      await answer();
      await btn("返回");
      assert.equal(sent.length, 0);
      await btn("反馈设置");
      await btn("从下一篇起参与反馈");
      await btn("返回");
      await btn("再抽一篇");
      await pickGoal();
      await answer(1);
      await btn("向作者报告此处卡住（只发题号）");
      await p.getByText("已报告当前节点", { exact: false }).waitFor();
      await answer(4);
      await p.getByText("本篇反馈已提交").waitFor();
      const save = await p.evaluate(() =>
        JSON.parse(localStorage.getItem("hlyh.v1")),
      );
      assert.equal(sent.length, 2);
      assert.equal(sent[0].stuck, 1);
      assert.ok(!sent[0].answers);
      assert.deepEqual(sent[1].answers, save.history[1].answers);
      assert.equal(sent[1].story, save.history[1].id);
      assert.equal(save.history[1].goal, 0);
      await btn("返回");
      await btn("再抽一篇");
      await pickGoal();
      await answer();
      await p.getByText("未确认提交成功", { exact: false }).waitFor();
      await btn("返回");
      await btn("再抽一篇");
      await pickGoal();
      await answer(2);
      await btn("返回");
      await btn("反馈设置");
      await btn("关闭反馈");
      await btn("返回");
      await btn("接着读");
      await answer(3);
      await btn("没说出口的话");
      assert.equal(sent.length, 3);
      console.log(name, "opt-in, opt-out, failure and payload checks OK");
    } finally {
      await b.close();
    }
  }
} finally {
  await server.close();
}
