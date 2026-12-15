import { validGoal, type Goal, type Run, type Story } from "./engine";
import book from "./review.json";

export { validGoal, type Goal };

export type OtherEffect = {
  name: string;
  metric: string;
  by: number;
  reason: string;
};
type StepEffect = {
  change: Record<string, number | undefined>;
  reason: string;
  other?: OtherEffect;
  others?: OtherEffect[];
};
type OutcomeEffect = StepEffect & {
  match: number[];
  gain: string;
  risk: string;
  reality?: string;
};
type GoalCheck = {
  min?: Record<string, number>;
  max?: Record<string, number>;
  slipMsg: string;
};
type ReviewEntry = {
  title: string;
  stakes?: string[];
  goals: string[];
  goalChecks?: (GoalCheck | null)[];
  reads?: StepEffect[];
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

export type VerdictInfo = {
  level: 0 | 1 | 2;
  base: 0 | 1 | 2;
  slip?: string;
};

export function verdictInfo(s: Story, r: Run): VerdictInfo | undefined {
  if (!validGoal(r.goal) || r.answers.length !== 5) return;
  const item = guide(s);
  const base = item.outcomes[r.answers[4]].match[r.goal];
  if (base === undefined) return;
  let level = base as 0 | 1 | 2;
  let slip: string | undefined;
  const check = item.goalChecks?.[r.goal];
  if (check && level > 0) {
    const bd = evaluate(s, r);
    const getVal = (k: string) => {
      const [actor, metric] = k.split(":");
      return bd.scores.find((x) => x.actor === actor && x.metric === metric)
        ?.points ?? 50;
    };
    const broken: string[] = [];
    for (const [k, floor] of Object.entries(check.min || {})) {
      const v = getVal(k);
      if (v < floor) broken.push(k.replace(":", "·") + "降至 " + v);
    }
    for (const [k, cap] of Object.entries(check.max || {})) {
      const v = getVal(k);
      if (v > cap) broken.push(k.replace(":", "·") + "升至 " + v);
    }
    if (broken.length > 0) {
      level = (level - 1) as 0 | 1 | 2;
      slip = check.slipMsg + "（" + broken.join("，") + "）";
    }
  }
  return { level, base: base as 0 | 1 | 2, slip };
}

export function verdict(s: Story, r: Run) {
  return verdictInfo(s, r)?.level;
}

export const mine = [
  "表达清晰度",
  "选择余地",
  "资源与机会",
  "外部口碑",
  "判断开放度",
  "线索相关度",
];
export const theirs = ["好感", "合作意愿", "继续接触意愿", "反噬风险"];
export const optionalMetrics = new Set(["资源与机会", "外部口碑", "反噬风险"]);
export const riskMetrics = new Set(["反噬风险"]);

export function tone(metric: string, diff: number): "up" | "down" | "flat" {
  if (diff === 0) return "flat";
  if (riskMetrics.has(metric)) return diff > 0 ? "down" : "up";
  return diff > 0 ? "up" : "down";
}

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
export type OtherNote = {
  name: string;
  reason: string;
};
export type Round = {
  step: number;
  reason: string;
  moves: Change[];
  others: OtherNote[];
  private: boolean;
};
export type Breakdown = {
  rounds: Round[];
  scores: Score[];
  actors: string[];
  unseen: string[];
  activeOptional: Set<string>;
};

export const signed = (n: number) =>
  n > 0 ? "+" + n : n < 0 ? "−" + -n : "持平";

export const basis: Record<string, string> = {
  好感: "此刻互动是否让对方感到亲近、信任或受到尊重。",
  合作意愿: "对方是否愿意把资源、机会或眼下的事继续和你做下去。",
  继续接触意愿:
    "对方是否更可能主动延续这段联系。频繁联系也可能来自自身利益。",
  反噬风险:
    "对方因丢面子、预期落空或觉得被利用，而在圈子里穿小鞋、传闲话或切断你人脉的风险（越高越危险）。",
  表达清晰度: "对方能否从你的话里听懂你的立场、条件与边界。",
  选择余地: "你是否仍能核实信息、灵活进退或体面退出。",
  资源与机会:
    "你是否辨别并保住了对方或圈子手里真正有价值的资源、信息与机会（一刀切虽安全，但也可能直接放弃可用渠道）。",
  外部口碑:
    "旁观者、共同圈子或你在意的其他关系对你的观感与信任度（含流言、人情账与站队风险）。",
  判断开放度: "你给不同解释留下多少空间。暂缓判断也有错过时机的代价。",
  线索相关度: "你优先核实的事能否辨别真伪或直接影响下一步选择。",
};

function thought(s: Story, index: number, answer: number): StepEffect {
  if (index === 0) {
    const custom = guide(s).reads?.[answer];
    if (custom) return custom;
    const open = answer === (s.openRead ?? 2);
    return {
      change: { 判断开放度: open ? 10 : -5 },
      reason:
        "你先沿着「" +
        s.hypotheses[answer] +
        "」这条线切入，注意力更集中。接下来可以用实际回应检验这个判断是否站得住脚。",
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

function collectOptional(item: ReviewEntry): Set<string> {
  const used = new Set<string>();
  const scan = (eff: StepEffect) => {
    for (const m of Object.keys(eff.change)) {
      if (optionalMetrics.has(m)) used.add(m);
    }
    const list = [
      ...(eff.other ? [eff.other] : []),
      ...(eff.others || []),
    ];
    for (const o of list) {
      if (optionalMetrics.has(o.metric)) used.add(o.metric);
    }
  };
  item.reads?.forEach(scan);
  item.first.forEach(scan);
  item.second.forEach(scan);
  item.outcomes.forEach(scan);
  return used;
}

// Always reconstruct from the answer path. Display order and chosen goal never affect character reactions.
export function evaluate(s: Story, r: Run): Breakdown {
  const item = guide(s);
  const scores: Score[] = [];
  const actors: string[] = [];
  const activeOptional = collectOptional(item);

  function add(actor: string) {
    if (actors.includes(actor)) return;
    actors.push(actor);
    const list = actor === "你" ? mine : theirs;
    for (const metric of list) {
      if (optionalMetrics.has(metric) && !activeOptional.has(metric)) continue;
      scores.push({ actor, metric, points: 50, moves: [] });
    }
  }

  add("你");
  add(s.who);

  const rounds = r.answers.map((choice, step) => {
    const inner = step === 0 || step === 2;
    const effect: StepEffect = inner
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
      let score = scores.find(
        (x) => x.actor === target && x.metric === metric,
      );
      if (!score) {
        score = { actor: target, metric, points: 50, moves: [] };
        scores.push(score);
      }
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
      change(
        mine.includes(metric) ? "你" : actor,
        metric,
        Number(by),
        effect.reason,
      );
    }

    const extraList = [
      ...(effect.other ? [effect.other] : []),
      ...(effect.others || []),
    ];
    const others: OtherNote[] = [];
    for (const o of extraList) {
      change(o.name, o.metric, o.by, o.reason);
      if (!others.some((x) => x.name === o.name && x.reason === o.reason))
        others.push({ name: o.name, reason: o.reason });
    }

    return {
      step,
      reason: effect.reason,
      moves,
      others,
      private: inner,
    };
  });

  return {
    scores,
    actors,
    rounds,
    unseen: (item.unseen || []).filter((name) => !actors.includes(name)),
    activeOptional,
  };
}

export type ActorSlot = "self" | "p1" | "p2" | "p3" | "p4";

const paletteSlots: ActorSlot[] = ["p1", "p2", "p3", "p4"];

function baseActorName(name: string) {
  return name
    .replace(/^[A-D]\s*·\s*/, "")
    .split("（")[0]
    .trim();
}

export type ActorPalette = {
  names: string[];
  slot: (name: string) => ActorSlot;
};

export function actorPalette(s: Story): ActorPalette {
  const item = guide(s);
  const byBase = new Map<string, ActorSlot>();
  const rawNames = new Set<string>();

  const register = (name?: string) => {
    if (!name || name === "你") return;
    const base = baseActorName(name);
    if (base.length < 2) return;
    if (!byBase.has(base)) {
      const next = paletteSlots[byBase.size % paletteSlots.length];
      byBase.set(base, next);
    }
    rawNames.add(base);
    if (name.length >= 2 && !/^[A-D]\s*·/.test(name)) rawNames.add(name);
  };

  register(s.who);
  register(s.secondWho);
  for (const ex of s.extra || []) register(ex[0]);
  for (const u of item.unseen || []) register(u);
  for (const list of [item.first, item.second, item.outcomes]) {
    for (const eff of list) {
      if (eff.other) register(eff.other.name);
      for (const o of eff.others || []) register(o.name);
    }
  }

  const names = [...rawNames].sort((a, b) => b.length - a.length);

  function slot(name: string): ActorSlot {
    if (name === "你") return "self";
    const base = baseActorName(name);
    const direct = byBase.get(base);
    if (direct) return direct;
    // Match prefix/substring against known bases (e.g. "C · 行业桌游圈口碑" -> 行业桌游圈)
    for (const [k, v] of byBase.entries()) {
      if (name.includes(k)) return v;
    }
    if (name.startsWith("A ·")) return "p1";
    if (name.startsWith("B ·")) return "p2";
    if (name.startsWith("C ·")) return "p3";
    if (name.startsWith("D ·")) return "p4";
    return "p1";
  }

  return { names, slot };
}

export function storyNames(s: Story): string[] {
  return actorPalette(s).names;
}
