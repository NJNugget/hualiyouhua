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
} from "../src/engine";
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
test("all 5832 paths with three distinct reactions and endings", () => {
  assert.equal(new Set(bank.map((s) => s.title)).size, 36);
  let count = 0;
  for (const s of bank) {
    for (const arr of [s.first, s.second, s.ends]) {
      assert.equal(new Set(arr.map((a) => a[1])).size, 3);
      assert.ok(arr.every((a) => a.length === 2 && a.every(Boolean)));
    }
    function walk(answers: number[]) {
      if (answers.length === 5) {
        const p = checkpoint(fresh(), { id: s.id, answers, share: false });
        assert.ok(s.ends[answers[4]][1]);
        assert.equal(p.history.length, 1);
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
test("multiple cycles and stage summaries", () => {
  let p = fresh();
  for (let i = 0; i < 72; i++) {
    const id = p.deck[i % 36];
    p = checkpoint(p, { id, answers: [2, 0, 1, 0, 2], share: false });
    if ((i + 1) % 4 === 0) assert.equal(summary(p.history.slice(-4)).length, 3);
  }
  assert.equal(new Set(p.history.slice(-36).map((r) => r.id)).size, 36);
});
