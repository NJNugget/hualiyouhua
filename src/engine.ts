import stories from "./stories.json";
export type Story = (typeof stories)[number];
export const bank = stories;
export const version = "1.0.0";
export const featured = [12, 9, 32, 35, 33, 36, 31, 34];
export const special =
  typeof import.meta.env !== "undefined" &&
  import.meta.env.VITE_SPECIAL === "love";
export const categories = [
  "职场关系",
  "朋友与社交",
  "旅行与陌生环境",
  "权力与资源",
  "金钱与利益",
  "情感与亲密关系",
];
export const titles = [
  "你觉得这句话背后有什么？",
  "你会怎么回？",
  "哪条信息更值得核实？",
  "接下来，你会怎么说？",
  "现在，你会怎么做？",
];
export const story = (id: number) => bank[id - 1];
export type Goal = 0 | 1 | 2 | 3;
export const validGoal = (x: unknown): x is Goal =>
  x === 0 || x === 1 || x === 2 || x === 3;
export type Run = {
  id: number;
  answers: number[];
  share: boolean;
  goal?: Goal;
};
export type Save = {
  deck: number[];
  history: Run[];
  active?: Run;
  mode: "local" | "share" | null;
};
export function shuffle<T>(items: T[]) {
  const a = items.slice();
  for (let n = a.length - 1; n > 0; n--) {
    const i = Math.floor(Math.random() * (n + 1));
    [a[i], a[n]] = [a[n], a[i]];
  }
  return a;
}
export function deal() {
  if (special) {
    const rest = shuffle(
      bank.map((s) => s.id).filter((id) => !featured.includes(id)),
    );
    return [...featured, ...rest];
  }
  const piles = categories.map((_, i) =>
    shuffle(bank.filter((s) => s.category === i).map((s) => s.id)),
  );
  const ids: number[] = [];
  for (let round = 0; round < 3; round++) {
    // In each 12-story block the three groups omit disjoint pairs.
    const order = shuffle([0, 1, 2, 3, 4, 5]);
    for (let pair = 0; pair < 3; pair++) {
      let group = shuffle(order.filter((_, i) => Math.floor(i / 2) !== pair));
      if (group.includes(5)) {
        group = group.filter((c) => c !== 5);
        group.splice(2 + Math.floor(Math.random() * 2), 0, 5);
      }
      ids.push(...group.map((c) => piles[c].pop()!));
    }
  }
  return ids;
}
export const fresh = (): Save => ({ deck: deal(), history: [], mode: null });
export function options(s: Story, i: number) {
  return [
    s.hypotheses,
    s.first.map((x) => x[0]),
    s.clues,
    s.second.map((x) => x[0]),
    s.ends.map((x) => x[0]),
  ][i];
}
export function checkpoint(prev: Save, r: Run): Save {
  if (r.answers.length < 5) return { ...prev, active: r };
  const history = prev.history.concat(r);
  return {
    ...prev,
    active: undefined,
    history,
    deck: history.length % bank.length === 0 ? deal() : prev.deck,
  };
}
export const key = special ? "hlyh.love.v1" : "hlyh.v1";
export function read(): Save {
  try {
    const p = JSON.parse(localStorage.getItem(key) || "null");
    const valid = (r: Run) =>
      Number.isInteger(r.id) &&
      story(r.id) &&
      (r.goal === undefined || validGoal(r.goal)) &&
      Array.isArray(r.answers) &&
      r.answers.every(
        (x, i) => Number.isInteger(x) && !!options(story(r.id), i)?.[x],
      );
    if (
      p &&
      p.deck.length === 36 &&
      new Set(p.deck).size === 36 &&
      p.deck.every((i: number) => story(i)) &&
      p.history.every((r: Run) => valid(r) && r.answers.length === 5) &&
      (!p.active || (valid(p.active) && p.active.answers.length < 5)) &&
      [null, "share", "local"].includes(p.mode)
    )
      return p;
  } catch {}
  return fresh();
}
export function summary(group: Run[]) {
  const gather = (k: number, test: (r: Run) => boolean) =>
    group
      .filter(test)
      .map((r) => ({
        name: story(r.id).title,
        answer: options(story(r.id), k)[r.answers[k]],
      }));
  const held = gather(0, (r) => r.answers[0] === (story(r.id).openRead ?? 2)),
    evidence = gather(2, (r) => r.answers[2] === story(r.id).evidence),
    clear = gather(3, (r) => r.answers[3] === 1);
  return [
    [
      "动机与判断",
      held.length + " 次在开场就兼顾了多方视角与利弊。",
      held.length > 1
        ? "你习惯把人、局势和代价放在一起看。下一步可以给猜想加一个核验动作：对方做出什么反应，你会立刻调整布局？"
        : "有初步判断后，试着多看一眼第三方观感或自身退路，别让单一猜测把后面的应对锁死。",
      held[0] || gather(0, () => true)[0],
    ],
    [
      "利益与证据",
      evidence.length + " 次优先核实了会影响决定的线索。",
      evidence.length > 2
        ? "你常把目光放在可以核实的事实。再问一句，谁能决定规则，决定失误后又是谁付代价？"
        : "试着把人物的身份和他能兑现的承诺分开。找一个独立来源核对，再做选择。",
      evidence[0] || gather(2, () => true)[0],
    ],
    [
      "沟通与边界",
      clear.length + " 次在第二轮直接谈到了具体条件。",
      clear.length > 1
        ? "说清条件后也要看行动。对方不接受时，你还可以改约、暂停或退出。"
        : "试一次把愿意做和不愿做的事分两句说。你也可以不解释，直接离开让你不安的场合。",
      clear[0] || gather(3, () => true)[0],
    ],
  ] as const;
}
