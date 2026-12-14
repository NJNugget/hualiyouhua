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
import { evaluate, guide, verdict, status } from "../src/score";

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

test("all 5832 paths with reactions, endings, goals, scores and future analysis", () => {
  assert.equal(new Set(bank.map((s) => s.title)).size, 36);
  let count = 0;
  for (const s of bank) {
    const g = guide(s);
    assert.ok(g, `missing review entry for story ${s.id}`);
    assert.equal(g.title, s.title);
    assert.equal(new Set(g.goals).size, 3);
    assert.equal(g.first.length, 3);
    assert.equal(g.second.length, 3);
    assert.equal(g.outcomes.length, 3);
    for (const o of g.outcomes) {
      assert.equal(o.match.length, 3);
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
          assert.ok(sc.points >= 0 && sc.points <= 100);
          for (const mv of sc.moves) {
            assert.equal(mv.from + mv.by, mv.to);
            assert.ok(mv.why.length > 0);
          }
        }
        for (const goal of [0, 1, 2] as Goal[]) {
          const v = verdict(s, { ...run, goal });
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
