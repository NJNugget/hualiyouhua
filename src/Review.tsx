import { useState } from "react";
import { story, options, type Story, type Run, type Goal } from "./engine";
import {
  basis,
  evaluate,
  guide,
  riskMetrics,
  signed,
  status,
  statusDetail,
  tone,
  validGoal,
  verdict,
  type Change,
  type Breakdown,
  type Round,
} from "./score";
import "./review.css";

export function GoalPicker({
  s,
  onChoose,
}: {
  s: Story;
  onChoose: (goal: Goal) => void;
}) {
  const item = guide(s);
  return (
    <div className="content fade">
      <div className="context">{s.setup}</div>
      {item.stakes && item.stakes.length > 0 && (
        <div className="stakesBox" aria-label="本场牵涉方与考量">
          <div className="kicker">本场牵涉 · 不只是 1 对 1</div>
          <div className="stakeTags">
            {item.stakes.map((st) => (
              <span key={st}>{st}</span>
            ))}
          </div>
        </div>
      )}
      <small>{s.who}</small>
      <div className="bubble">{s.open}</div>
      <h3>开始前，你最看重什么结果？</h3>
      <p className="hint">
        除了眼前的关系，也把资源机会、旁人眼光、穿小鞋风险或你现有的其他关系一并纳入考量。答完后会对照这份期待复盘，选项不会改变人物反应。
      </p>
      <div className="choices goals">
        {item.goals.map((g, i) => (
          <button key={i} onClick={() => onChoose(i as Goal)}>
            <em>0{i + 1}</em>
            <span>{g}</span>
          </button>
        ))}
      </div>
      <small className="legend">
        各方维度均从 50 起算，范围 0–100；其中「反噬风险」越低越安全。分数只模拟故事内的互动变化，高好感不等于同意或安全。
      </small>
    </div>
  );
}

const stepNames = [
  "初步判断",
  "第一句回应",
  "核实线索",
  "第二句回应",
  "最后的行动",
];

function Delta({ d }: { d: Change }) {
  return <span className={"delta " + tone(d.metric, d.by)}>{signed(d.by)}</span>;
}

function Movement({ round }: { round: Round }) {
  return (
    <div className="movement">
      {round.moves.map((d) => (
        <div className="scoreline" key={d.actor + d.metric}>
          <span className="scoreLabel">
            {d.actor} · {d.metric}
          </span>
          <span className="scoreVal">
            <span className="before">{d.from} → </span>
            <strong>{d.to}</strong>
            <Delta d={d} />
          </span>
        </div>
      ))}
      <p>{round.reason}</p>
      {round.others.map((note, idx) => (
        <p className="otherNote" key={idx}>
          {note}
        </p>
      ))}
    </div>
  );
}

function Ledger({
  data,
  end = false,
}: {
  data: Breakdown;
  end?: boolean;
}) {
  return (
    <div className="ledger">
      {data.actors.map((actor) => (
        <div className="actorGroup" key={actor}>
          <h4>
            {actor}
            {actor === "你" ? "的状态" : "对你的态度"}
          </h4>
          {data.scores
            .filter(
              (x) =>
                x.actor === actor &&
                !(
                  riskMetrics.has(x.metric) &&
                  actor !== data.actors[1] &&
                  x.moves.length === 0
                ),
            )
            .map(({ metric, points, moves }) => {
              const isRisk = riskMetrics.has(metric);
              const cls = tone(metric, points - 50);
              return (
                <details key={metric}>
                  <summary>
                    <span className="metricName">{metric}</span>
                    <span className="track" aria-hidden="true">
                      <i
                        className={isRisk && points > 50 ? "riskBar" : ""}
                        style={{ width: points + "%" }}
                      />
                    </span>
                    <strong>{points}</strong>
                    <span className={"delta " + cls}>
                      {signed(points - 50)}
                    </span>
                  </summary>
                  <div className="detail">
                    <small>{basis[metric]}</small>
                    {moves.map((d) => (
                      <div className="moveEntry" key={d.step}>
                        <b>
                          {stepNames[d.step]}　{d.from} → {d.to}（
                          {signed(d.by)}）
                        </b>
                        <p>{d.why}</p>
                      </div>
                    ))}
                    {!moves.length && (
                      <p>还没有足够线索调整这一项，保留起点分 50。</p>
                    )}
                  </div>
                </details>
              );
            })}
        </div>
      ))}
      {end && data.unseen.length > 0 && (
        <small className="unseenNote">
          {data.unseen.join("、")}没有直接回应这条路径，不推算态度。
        </small>
      )}
      <small className="legend">
        每项从 50 起算，满分 100；「反噬风险」越低越安全，其余维度越高越有利。变化 5、10、15 分分别表示轻微、明显、强烈。
      </small>
    </div>
  );
}

export function StepNote({ s, run }: { s: Story; run: Run }) {
  const data = evaluate(s, run);
  const last = data.rounds.at(-1)!;
  return (
    <aside className="stepNote" aria-label="本次分数变化">
      <div className="kicker">
        {last.private ? "你的判断 · 对方尚不知情" : "这句话带来的变化"}
      </div>
      <Movement round={last} />
      <details className="allScores">
        <summary>查看各方累计分</summary>
        <Ledger data={data} />
      </details>
    </aside>
  );
}

export function GoalLine({ s, r }: { s: Story; r: Run }) {
  const g = validGoal(r.goal) ? guide(s).goals[r.goal] : undefined;
  return g ? (
    <div className="goalLine">
      <em>本篇期待</em>
      <span>{g}</span>
    </div>
  ) : null;
}

function Alternative({ s, r }: { s: Story; r: Run }) {
  const [compare, set] = useState<number>();
  const last = r.answers[4];
  const alt =
    compare === undefined
      ? undefined
      : { ...r, answers: r.answers.slice(0, 4).concat(compare) };
  const item = guide(s);
  const match = alt && verdict(s, alt);
  return (
    <details className="compare">
      <summary>如果最后换个回应呢？</summary>
      <small>只替换最后一步，对照同一份期待，不改动已保存记录。</small>
      <div className="altButtons">
        {s.ends.map(
          ([choice], j) =>
            j !== last && (
              <button
                key={j}
                aria-pressed={j === compare}
                onClick={() => set(j)}
              >
                {choice}
              </button>
            ),
        )}
      </div>
      {alt && compare !== undefined && (
        <div className="altResult" role="status">
          {match !== undefined && (
            <div className={"altHead match-" + match}>
              <span>同一个期待</span>
              <strong>{status[match]}</strong>
            </div>
          )}
          <p>{s.ends[compare][1]}</p>
          <Movement round={evaluate(s, alt).rounds[4]} />
          {item.outcomes[compare].reality && (
            <div className="realityCard compact">
              <span>局势与机会核验</span>
              <p>{item.outcomes[compare].reality}</p>
            </div>
          )}
          <div className="future compact">
            <div className="futureCard gain">
              <span>日后的益处</span>
              <p>{item.outcomes[compare].gain}</p>
            </div>
            <div className="futureCard risk">
              <span>后续的风险</span>
              <p>{item.outcomes[compare].risk}</p>
            </div>
          </div>
        </div>
      )}
    </details>
  );
}

export function Outcome({ s, r }: { s: Story; r: Run }) {
  const item = guide(s);
  const k = r.answers[4];
  const end = item.outcomes[k];
  const data = evaluate(s, r);
  const match = verdict(s, r);
  const goalText = validGoal(r.goal) ? item.goals[r.goal] : undefined;
  const topMoves = data.scores
    .filter((x) => x.points !== 50)
    .sort((a, b) => Math.abs(b.points - 50) - Math.abs(a.points - 50))
    .slice(0, 4);

  return (
    <div className="outcome">
      <div
        className={
          "highlight " + (match === undefined ? "match-none" : "match-" + match)
        }
      >
        <div className="highlightTop">
          <small>
            {match === undefined
              ? "整体结果 · 旧版未设期待"
              : "整体结果 · 期待对照"}
          </small>
          {match !== undefined && (
            <span className="statusPill">{status[match]}</span>
          )}
        </div>
        <h2>{match === undefined ? "这次的结果" : status[match]}</h2>
        {goalText && (
          <p className="goalEcho">
            <span>你的期待</span>
            {goalText}
          </p>
        )}
        {match !== undefined && (
          <p className="matchDesc">{statusDetail[match]}</p>
        )}
        {topMoves.length > 0 && (
          <div className="highlightMetrics" aria-label="关键维度变化">
            {topMoves.map((x) => (
              <div className="metricChip" key={x.actor + x.metric}>
                <span>
                  {x.actor} · {x.metric}
                </span>
                <b>
                  {x.points}
                  <i className={"delta " + tone(x.metric, x.points - 50)}>
                    {signed(x.points - 50)}
                  </i>
                </b>
              </div>
            ))}
          </div>
        )}
      </div>

      <h3>实际发生了什么？</h3>
      <blockquote>{s.ends[k][0]}</blockquote>
      <p>{s.ends[k][1]}</p>
      <div className="finalImpact">
        <div className="kicker">最后一步的影响</div>
        <Movement round={data.rounds[4]} />
      </div>

      {end.reality && (
        <div className="realityCard">
          <span>局势与机会核验</span>
          <p>{end.reality}</p>
        </div>
      )}

      <section className="future">
        <h3>形成这种关系后，日后会怎样？</h3>
        <div className="futureGrid">
          <div className="futureCard gain">
            <span>日后的益处</span>
            <p>{end.gain}</p>
          </div>
          <div className="futureCard risk">
            <span>后续的风险</span>
            <p>{end.risk}</p>
          </div>
        </div>
      </section>

      <section>
        <h3>各方最终分数</h3>
        <small>
          点开任一项，回看每一步的加减原因。期待对照看实际结局，分数记录整段过程。
        </small>
        <Ledger data={data} end />
      </section>

      <Alternative s={s} r={r} />
    </div>
  );
}

export function ReviewHistory({ s, r }: { s: Story; r: Run }) {
  const data = evaluate(s, r);
  return (
    <details className="timeline">
      <summary>逐步回看选择与分数变化</summary>
      {data.rounds.map((round) => (
        <section key={round.step}>
          <small>{stepNames[round.step]}</small>
          <b>{options(s, round.step)[r.answers[round.step]]}</b>
          {round.step === 1 && (
            <p className="replyQuote">
              {s.who}：“{s.first[r.answers[1]][1]}”
            </p>
          )}
          {round.step === 3 && (
            <p className="replyQuote">
              {s.secondWho || s.who}：“{s.second[r.answers[3]][1]}”
            </p>
          )}
          <Movement round={round} />
        </section>
      ))}
    </details>
  );
}

export function StageResult({ group }: { group: Run[] }) {
  const results = group.map((r) => ({
    s: story(r.id),
    r,
    m: verdict(story(r.id), r),
  }));
  const total = results.filter((x) => x.m !== undefined).length;
  if (!total) return null;
  return (
    <section className="stage">
      <h3>这四篇，离期待有多近？</h3>
      <div className="stageCounts">
        {[2, 1, 0].map((k) => (
          <div className={"stageBox match-" + k} key={k}>
            <strong>{results.filter((x) => x.m === k).length}</strong>
            <span>{status[k]}</span>
          </div>
        ))}
      </div>
      <div className="stageList">
        {results.map(({ s, r, m }) => {
          const g = validGoal(r.goal) ? guide(s).goals[r.goal] : undefined;
          return (
            <div className="stageGoal" key={s.id}>
              <div>
                <b>{s.title}</b>
                <small>{g || "旧版未设期待"}</small>
              </div>
              <em className={m === undefined ? "flat" : "match-" + m}>
                {m === undefined ? "—" : status[m]}
              </em>
            </div>
          );
        })}
      </div>
    </section>
  );
}
