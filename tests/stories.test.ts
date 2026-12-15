import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bank,
  story,
  deal,
  checkpoint,
  fresh,
  options,
  summary,
  validGoal,
  type Goal,
} from "../src/engine";
import {
  evaluate,
  guide,
  verdict,
  verdictInfo,
  status,
  mine,
  theirs,
  tone,
} from "../src/score";

const allMetrics = new Set([...mine, ...theirs]);

test("10000 decks meet group, placement and coverage constraints", () => {
  for (let n = 0; n < 10000; n++) {
    const d = deal();
    assert.equal(new Set(d).size, 36);
    for (let j = 0; j < 36; j += 4) {
      const cats = d.slice(j, j + 4).map((i) => story(i).category);
      assert.equal(new Set(cats).size, 4);
      assert.ok(!cats.slice(0, 2).includes(5));
    }
  }
});

test("risk-inverted metrics report rising risk as negative tone", () => {
  assert.equal(tone("反噬风险", 15), "down");
  assert.equal(tone("反噬风险", -10), "up");
  assert.equal(tone("反噬风险", 0), "flat");
  assert.equal(tone("资源与机会", 10), "up");
  assert.equal(tone("外部口碑", -15), "down");
});

test("all 5832 paths with reactions, endings, goals, multi-party scores and reality checks", () => {
  assert.equal(new Set(bank.map((s) => s.title)).size, 36);
  let count = 0;
  for (const s of bank) {
    const g = guide(s);
    assert.ok(g, `missing review entry for story ${s.id}`);
    assert.equal(g.title, s.title);
    assert.equal(s.hypotheses.length, 3, `story ${s.id} should have 3 concrete hypotheses`);
    assert.ok(
      s.hypotheses.every((h) => !h.includes("先不下结论")),
      `story ${s.id} still uses formulaic hypothesis`,
    );
    assert.equal(g.reads?.length, 3, `story ${s.id} should have 3 tailored reads`);
    assert.ok(g.goals.length === 3 || g.goals.length === 4);
    assert.equal(new Set(g.goals).size, g.goals.length);
    assert.equal(g.first.length, 3);
    assert.equal(g.second.length, 3);
    assert.equal(g.outcomes.length, 3);
    for (const o of g.outcomes) {
      assert.equal(o.match.length, g.goals.length);
      assert.ok(o.match.every((m) => m === 0 || m === 1 || m === 2));
      assert.ok(o.gain.length > 0 && o.risk.length > 0);
    }
    for (const arr of [s.first, s.second, s.ends]) {
      assert.equal(new Set(arr.map((a) => a[1])).size, 3);
      assert.ok(arr.every((a) => a.length === 2 && a.every(Boolean)));
    }
    function walk(answers: number[]) {
      if (answers.length === 5) {
        const legacy = { id: s.id, answers, share: false };
        assert.equal(verdict(s, legacy), undefined);
        const run = { id: s.id, answers, share: false, goal: 1 as Goal };
        const p = checkpoint(fresh(), run);
        assert.ok(s.ends[answers[4]][1]);
        assert.equal(p.history.length, 1);
        assert.equal(p.history[0].goal, 1);

        const bd = evaluate(s, run);
        assert.equal(bd.rounds.length, 5);
        assert.ok(bd.actors.includes("你"));
        assert.ok(bd.actors.includes(s.who));
        for (const sc of bd.scores) {
          assert.ok(allMetrics.has(sc.metric), `unknown metric ${sc.metric}`);
          assert.ok(sc.points >= 0 && sc.points <= 100);
          for (const mv of sc.moves) {
            assert.equal(mv.from + mv.by, mv.to);
            assert.ok(mv.why.length > 0);
          }
        }
        for (let gi = 0; gi < g.goals.length; gi++) {
          const v = verdict(s, { ...run, goal: gi as Goal });
          assert.ok(v !== undefined && Boolean(status[v]));
        }
        count++;
        return;
      }
      const o = options(s, answers.length);
      assert.equal(new Set(o).size, answers.length === 2 ? 2 : 3);
      o.forEach((x, i) => {
        assert.ok(x);
        walk([...answers, i]);
      });
    }
    walk([]);
  }
  assert.equal(count, 5832);
});

test("upgraded multi-stakeholder stories expose stakes, 4 goals, winnable paths, and process slips", () => {
  for (const id of [9, 12, 31, 32, 33, 34, 35, 36]) {
    const s = story(id);
    const g = guide(s);
    assert.ok(g.stakes && g.stakes.length >= 3, `story ${id} missing stakes`);
    assert.equal(g.goals.length, 4, `story ${id} should have 4 goals`);
    assert.ok(
      g.outcomes.every((o) => Boolean(o.reality)),
      `story ${id} missing reality verification`,
    );
    const paths: number[][] = [];
    const walk = (a: number[]) => {
      if (a.length === 5) {
        paths.push(a);
        return;
      }
      for (let i = 0; i < options(s, a.length).length; i++) walk([...a, i]);
    };
    walk([]);
    for (let gi = 0; gi < 4; gi++) {
      let wins = 0;
      let slips = 0;
      for (const answers of paths) {
        const vi = verdictInfo(s, {
          id,
          goal: gi as Goal,
          answers,
          share: false,
        })!;
        if (vi.level === 2) wins++;
        if (vi.slip) slips++;
      }
      assert.ok(wins > 0, `story ${id} goal ${gi} has no winning path`);
      assert.ok(slips > 0, `story ${id} goal ${gi} has no process slip check`);
    }
  }
  const h = evaluate(story(12), {
    id: 12,
    goal: 2,
    answers: [0, 1, 1, 0, 2],
    share: false,
  });
  assert.ok(h.actors.includes("周临"));
  assert.ok(h.actors.includes("行业桌游圈"));
  assert.ok(h.scores.some((x) => x.metric === "资源与机会"));
  assert.ok(h.scores.some((x) => x.metric === "反噬风险"));
});

test("multiple cycles, goal preservation and stage summaries", () => {
  let p = fresh();
  for (let i = 0; i < 72; i++) {
    const id = p.deck[i % 36];
    const goal = (i % 3) as Goal;
    p = checkpoint(p, { id, goal, answers: [2, 0, 1, 0, 2], share: false });
    assert.ok(validGoal(p.history.at(-1)!.goal));
    if ((i + 1) % 4 === 0) assert.equal(summary(p.history.slice(-4)).length, 3);
  }
  assert.equal(new Set(p.history.slice(-36).map((r) => r.id)).size, 36);
});
