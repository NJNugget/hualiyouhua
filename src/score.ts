import { validGoal, type Goal, type Run, type Story } from "./engine";
import book from "./review.json";

export { validGoal, type Goal };

type StepEffect = {
  change: Record<string, number | undefined>;
  reason: string;
};
type OtherEffect = {
  name: string;
  metric: string;
  by: number;
  reason: string;
};
type OutcomeEffect = StepEffect & {
  match: number[];
  gain: string;
  risk: string;
  other?: OtherEffect;
};
type ReviewEntry = {
  title: string;
  goals: string[];
  first: StepEffect[];
  second: StepEffect[];
  outcomes: OutcomeEffect[];
  unseen?: string[];
};

const entries = book as ReviewEntry[];

export const guide = (s: Story) => entries[s.id - 1];
export const status = ["未达成", "部分达成", "已达成"] as const;
export const statusDetail = [
  "结果与你的初始期待存在明显落差",
  "部分靠近了你的期待，但留下了额外代价或未解之处",
  "整体结果与你进入情境前的期待一致",
] as const;

export function verdict(s: Story, r: Run) {
  if (!validGoal(r.goal) || r.answers.length !== 5) return;
  return guide(s).outcomes[r.answers[4]].match[r.goal] as 0 | 1 | 2;
}

export const mine = ["表达清晰度", "选择余地", "判断开放度", "线索相关度"];
export const theirs = ["好感", "合作意愿", "继续接触意愿"];

export type Change = {
  actor: string;
  metric: string;
  from: number;
  to: number;
  by: number;
  why: string;
  step: number;
};
export type Score = {
  actor: string;
  metric: string;
  points: number;
  moves: Change[];
};
export type Round = {
  step: number;
  reason: string;
  moves: Change[];
  other?: string;
  private: boolean;
};
export type Breakdown = {
  rounds: Round[];
  scores: Score[];
  actors: string[];
  unseen: string[];
};

export const signed = (n: number) =>
  n > 0 ? "+" + n : n < 0 ? "−" + -n : "持平";

export const basis: Record<string, string> = {
  好感: "此刻互动是否让对方感到亲近或受到尊重。",
  合作意愿: "对方是否愿意和你一起把眼下的事做下去。",
  继续接触意愿:
    "对方是否更可能主动延续这段联系。频繁联系也可能来自自身利益。",
  表达清晰度: "对方能否从你的话里听懂你想做什么、拒绝什么。",
  选择余地: "你是否仍能核实信息、改变安排或退出。",
  判断开放度: "你给不同解释留下多少空间。暂缓判断也有错过时机的代价。",
  线索相关度: "你优先核实的事能否影响下一步选择。",
};

function thought(s: Story, index: number, answer: number): StepEffect {
  if (index === 0) {
    const open = answer === 2;
    return {
      change: { 判断开放度: open ? 10 : -5 },
      reason: open
        ? "你给两种解释都留了位置。好处是能随下一句修正判断，代价是暂时还没有行动方向。"
        : "你先沿着「" +
          s.hypotheses[answer] +
          "」这条线想，注意力更集中。别急着排除另一个可能，也留意与直觉不符的回应。",
    };
  }
  const sound = s.evidence === answer;
  return {
    change: { 线索相关度: sound ? 10 : -10 },
    reason: sound
      ? "你抓住了「" +
        s.clues[answer] +
        "」。这比「" +
        s.clues[1 - answer] +
        "」更能检验眼下的猜测，接下来可以看对方怎么回应。"
      : "「" +
        s.clues[answer] +
        "」能补充背景，却很难决定下一步。优先弄清「" +
        s.clues[s.evidence] +
        "」，更容易看见选择的代价。",
  };
}

// Always reconstruct from the answer path. Display order and chosen goal never affect character reactions.
export function evaluate(s: Story, r: Run): Breakdown {
  const item = guide(s);
  const scores: Score[] = [];
  const actors: string[] = [];

  function add(actor: string) {
    if (actors.includes(actor)) return;
    actors.push(actor);
    for (const metric of actor === "你" ? mine : theirs)
      scores.push({ actor, metric, points: 50, moves: [] });
  }

  add("你");
  add(s.who);

  const rounds = r.answers.map((choice, step) => {
    const inner = step === 0 || step === 2;
    const effect = inner
      ? thought(s, step, choice)
      : step === 1
        ? item.first[choice]
        : step === 3
          ? item.second[choice]
          : item.outcomes[choice];
    const actor = step === 3 && s.secondWho ? s.secondWho : s.who;
    const moves: Change[] = [];

    function change(
      target: string,
      metric: string,
      by: number,
      why: string,
    ) {
      add(target);
      const score = scores.find(
        (x) => x.actor === target && x.metric === metric,
      )!;
      const from = score.points;
      const to = Math.min(100, Math.max(0, from + by));
      const move: Change = {
        actor: target,
        metric,
        from,
        to,
        by: to - from,
        step,
        why,
      };
      score.moves.push(move);
      score.points = to;
      moves.push(move);
    }

    for (const [metric, by] of Object.entries(effect.change)) {
      if (by === undefined) continue;
      change(mine.includes(metric) ? "你" : actor, metric, Number(by), effect.reason);
    }

    const other = step === 4 ? item.outcomes[choice].other : undefined;
    if (other) change(other.name, other.metric, other.by, other.reason);

    return {
      step,
      reason: effect.reason,
      moves,
      other: other?.reason,
      private: inner,
    };
  });

  return {
    scores,
    actors,
    rounds,
    unseen: (item.unseen || []).filter((name) => !actors.includes(name)),
  };
}
