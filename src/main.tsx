import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  type Save,
  type Run,
  type Goal,
  read,
  fresh,
  story,
  categories,
  titles,
  bank,
  featured,
  special,
  key,
  options,
  checkpoint,
  summary,
  shuffle,
  validGoal,
} from "./engine";
import { online, submit, stop } from "./feedback";
import { actorPalette, guide, status, verdict, type ActorPalette } from "./score";
import {
  Emphasize,
  GoalPicker,
  GoalLine,
  StepNote,
  Outcome,
  ReviewHistory,
  StageResult,
} from "./Review";
import cover from "./images/cover.jpg";
import "./style.css";

if (import.meta.env.DEV || location.protocol === "file:")
  window.addEventListener("hashchange", () => location.reload());
const debug =
  (import.meta.env.DEV || location.protocol === "file:") &&
  location.hash === "#debug";
const local = location.protocol === "file:";
const pad = (n: number) => String(n).padStart(2, "0");
const intro = "你将扮演成年角色，经历涉及性与权力的虚构故事。";
const notice =
  "参与反馈后，每完成一篇，逐题选择与剧情路径将自动发至作者的私有 GitHub 仓库，用于改进题目和排查问题。明细保留 30 天。可随时关闭，不影响体验。";
type Page =
  | "home"
  | "quiz"
  | "end"
  | "voice"
  | "analysis"
  | "log"
  | "report"
  | "settings"
  | "debug"
  | "consent";
function Icon({ name }: { name: string }) {
  return (
    <svg
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d={
          (
            {
              back: "M20 12H4m7-7-7 7 7 7",
              next: "m9 5 7 7-7 7",
              log: "M3 11a9 9 0 1 1 2.2 7M3 5v6h6m3-4v5l3 2",
              settings: "M3 7h6m4 0h8M3 17h10m4 0h4M9 5v4h4V5zM13 15v4h4v-4z",
              arrow: "M3 12h18m-7-7 7 7-7 7",
            } as Record<string, string>
          )[name]
        }
      />
    </svg>
  );
}
function Button({
  children,
  onClick,
  light = false,
}: {
  children: ReactNode;
  onClick: () => void;
  light?: boolean;
}) {
  return (
    <button className={light ? "action light" : "action"} onClick={onClick}>
      {children}
    </button>
  );
}
function App() {
  const [save, setSave] = useState(() => (debug ? fresh() : read())),
    [page, go] = useState<Page>(debug ? "debug" : "home"),
    [run, setRun] = useState<Run>({ id: 1, answers: [], share: false }),
    [retry, setRetry] = useState(false),
    [who, select] = useState(0),
    [report, showReport] = useState(0),
    [msg, say] = useState(""),
    [volatile, warn] = useState(false),
    [confirm, setConfirm] = useState(false);
  const [did, setDid] = useState(1),
    [dgoal, setDgoal] = useState<Goal>(0),
    [path, setPath] = useState([0, 0, 0, 0, 0]);
  const h = save.history,
    n = h.length,
    stage = Math.floor(n / 4),
    s = story(run.id),
    a = run.answers,
    i = a.length,
    active = save.active;
  const reveal = [s.who, "你", ...(s.extra || []).map((x) => x[0])];
  const quote = [...s.voices, ...(s.extra || []).map((x) => x[1])][who] || "";
  const clip = quote.search(/[。！？]/) + 1;
  const head = useRef<HTMLHeadingElement>(null);
  const group = h.slice(report * 4, report * 4 + 4);
  useEffect(() => {
    window.scrollTo(0, 0);
    head.current?.focus({ preventScroll: true });
    setConfirm(false);
  }, [page, i, run.id, run.goal]);
  useEffect(() => {
    function change(e: StorageEvent) {
      if (e.key === key) {
        stop();
        location.reload();
      }
    }
    window.addEventListener("storage", change);
    return () => window.removeEventListener("storage", change);
  }, []);
  function update(p: Save) {
    setSave(p);
    if (debug) return;
    try {
      localStorage.setItem(key, JSON.stringify(p));
    } catch {
      warn(true);
    }
  }
  function startStory(id: number) {
    const r: Run = { id, answers: [], share: false };
    setRetry(false);
    setRun(r);
    say("");
    update({ ...save, active: r });
    go("quiz");
  }
  function start(mode = save.mode) {
    if (!mode && online && !debug) {
      go("consent");
      return;
    }
    const choice = online && !debug ? mode : null;
    const r = active || {
      id: save.deck[n % bank.length],
      answers: [],
      share: choice === "share",
    };
    setRetry(false);
    setRun(r);
    say("");
    update({ ...save, mode: choice, active: r });
    go("quiz");
  }
  function jump(r: Run, dest: Page) {
    setRetry(true);
    setRun({ ...r, share: false });
    go(dest);
    select(0);
    say("");
  }
  function next() {
    if (n % 4 === 0 && n > 0 && !retry) {
      showReport(stage - 1);
      go("report");
    } else start();
  }
  function chooseGoal(goal: Goal) {
    const result = { ...run, goal };
    setRun(result);
    if (!retry) update(checkpoint(save, result));
  }
  function pick(x: number) {
    const result = { ...run, answers: [...a, x] };
    setRun(result);
    if (!retry) update(checkpoint(save, result));
    if (i === 4) {
      go("end");
      select(0);
      if (result.share && !retry && save.mode === "share") {
        say("正在提交本篇反馈…");
        void submit(result).then(say);
      }
    }
  }
  function chooseShare(enable: boolean) {
    stop();
    say("");
    update({
      ...save,
      mode: enable ? "share" : "local",
      active: active && { ...active, share: false },
    });
  }
  const header = (title: string, back: Page = "home", label = "") => (
    <header>
      <button
        className="icon"
        aria-label="返回"
        onClick={() => go(debug ? "debug" : back)}
      >
        <Icon name="back" />
      </button>
      <h2 tabIndex={-1} ref={head}>
        {title}
      </h2>
      <span>{label}</span>
    </header>
  );
  const art = (
    <div
      role="img"
      aria-label={categories[s.category] + "场景"}
      className="place"
      style={{
        backgroundPosition:
          (s.category % 2 ? "100%" : "0%") +
          " " +
          Math.floor(s.category / 2) * 50 +
          "%",
      }}
    />
  );
  const finishRow = (
    <div className="row">
      <Button
        light
        onClick={() => jump({ id: run.id, answers: [], share: false }, "quiz")}
      >
        换个回答
      </Button>
      <Button onClick={() => (debug ? go("debug") : next())}>
        {debug
          ? "调试台"
          : n % 4 === 0 && !retry
            ? "查看阶段报告"
            : active
              ? "继续未完故事"
              : "再抽一篇"}
      </Button>
    </div>
  );
  const record = (r: Run, j: number) => {
    const m = verdict(story(r.id), r);
    return (
      <button key={j} className="line" onClick={() => jump(r, "end")}>
        <em>{pad(j + 1)}</em>
        <b>{story(r.id).title}</b>
        {m !== undefined && (
          <span className={"lineBadge match-" + m}>{status[m]}</span>
        )}
        <Icon name="next" />
      </button>
    );
  };
  const pickingGoal = i === 0 && !validGoal(run.goal);
  const palette = actorPalette(s);
  const first = s.first[a[1]],
    second = s.second[a[3]];
  const ans = (k: number) => options(s, k)[a[k]];
  const pair = (text: string, reply: string, name: string) => (
    <>
      <div className="bubble me">
        <Emphasize text={text} palette={palette} />
      </div>
      <div className={"speaker " + palette.slot(name)}>{name}</div>
      <div className="bubble">
        <Emphasize text={reply} palette={palette} />
      </div>
    </>
  );
  const trail = (
    <details>
      <summary>回看我的选择</summary>
      {a.map((_, j) => (
        <section key={j}>
          <small>{j === 0 ? s.question : titles[j]}</small>
          <p>{ans(j)}</p>
          {j === 1 && <p>“{first[1]}”</p>}
          {j === 3 && <p>“{second[1]}”</p>}
        </section>
      ))}
    </details>
  );
  return (
    <>
      {volatile && (
        <div role="status" className="warning">
          浏览器无法保存进度，关闭页面前请先完成体验。
        </div>
      )}
      {page === "home" && (
        <div className="home">
          <div className="mast">
            <h1>
              话里有话<span>。</span>
            </h1>
            <nav>
              <button
                aria-label="历史与报告"
                className="icon"
                onClick={() => go("log")}
              >
                <Icon name="log" />
              </button>
              <button
                aria-label="反馈设置"
                className="icon"
                onClick={() => go("settings")}
              >
                <Icon name="settings" />
              </button>
            </nav>
          </div>
          <img
            src={cover}
            className="cover"
            alt="车窗里，一位年轻女性的侧影与倒影"
          />
          <div className="homeText">
            <div className="eyeline">
              <span>
                {special
                  ? "情感与多方关系试玩"
                  : active
                    ? "未完的故事"
                    : "随机故事"}
              </span>
              <span>
                {special
                  ? "精选 " + featured.length + " 篇　·　离线专版"
                  : (n === 0 && !active ? "共 36 篇" : "已读 " + n + " 篇") +
                    "　·　每篇 3–5 分钟"}
              </span>
            </div>
            <h2>
              {active ? (
                story(active.id).title
              ) : (
                <>
                  如果你在场，
                  <br />
                  你会怎么接这句话？
                </>
              )}
            </h2>
            <p>
              {active
                ? story(active.id).setup
                : "走进一段对话，先写下你的期待，再选出回应。实时看各方分数的变化，结局对照你的期待与日后风险。"}
            </p>
            <Button onClick={() => start()}>
              {active
                ? "接着读"
                : special
                  ? n
                    ? "继续下一篇"
                    : "按顺序开始试玩"
                  : n
                    ? "再抽一篇"
                    : "随机抽一篇"}{" "}
              <Icon name="arrow" />
            </Button>
            {special && (
              <div className="featuredList" aria-label="精选情感与关系篇目">
                <div className="kicker">点选任意一篇直接开始</div>
                {featured.map((fid, idx) => {
                  const fs = story(fid);
                  const fp = actorPalette(fs);
                  const done = h.filter((r) => r.id === fid).at(-1);
                  const m = done ? verdict(fs, done) : undefined;
                  const tags = guide(fs).stakes?.slice(0, 2).join(" · ");
                  return (
                    <button
                      key={fid}
                      className="featuredItem"
                      onClick={() => startStory(fid)}
                    >
                      <em>{pad(idx + 1)}</em>
                      <div className="featuredBody">
                        <b>{fs.title}</b>
                        {tags && (
                          <small>
                            <Emphasize text={tags} palette={fp} />
                          </small>
                        )}
                      </div>
                      {m !== undefined ? (
                        <span className={"lineBadge match-" + m}>
                          {status[m]}
                        </span>
                      ) : (
                        <Icon name="next" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="meter">
              {Array.from({ length: 4 }, (_, j) => (
                <i key={j} className={j < n % 4 ? "filled" : ""} />
              ))}
            </div>
            <div className="subrow">
              <small>
                再读 {4 - (n % 4)} 篇生成{n >= 4 ? "下一份" : "阶段"}报告
              </small>
              <button className="link" onClick={() => go("log")}>
                历史与报告 ›
              </button>
            </div>
            <small className="foot">
              {intro}
              {!online ? " 仅本机体验，回答不会上传。" : ""}
            </small>
          </div>
        </div>
      )}
      {page === "consent" && (
        <>
          {header("开始之前")}
          <div className="content">
            <h3>由你决定是否分享</h3>
            <p>{intro}</p>
            <p>{notice}</p>
            <p>
              不收集姓名，不主动记录设备标识。若参与人数少，作者仍有可能认出你。拒绝分享时，答题记录只留在本机。
            </p>
            <Button light onClick={() => start("share")}>
              参与反馈并开始
            </Button>
            <Button light onClick={() => start("local")}>
              仅在本机体验
            </Button>
          </div>
        </>
      )}
      {page === "quiz" && (
        <>
          {header(
            s.title,
            "home",
            pickingGoal
              ? retry
                ? "重玩"
                : "期待"
              : (retry ? "重玩 " : "") + (i + 1) + "/5",
          )}
          {pickingGoal ? (
            <GoalPicker s={s} onChoose={chooseGoal} />
          ) : (
            <div key={s.id + "-" + i} className="content fade">
              <GoalLine s={s} r={run} />
              {i < 2 ? (
                <>
                  <div className="context">
                    <Emphasize text={s.setup} palette={palette} />
                  </div>
                  <div className={"speaker " + palette.slot(s.who)}>
                    {s.who}
                  </div>
                  <div className="bubble">
                    <Emphasize text={s.open} palette={palette} />
                  </div>
                  {i === 1 && (
                    <>
                      <div className="pickedNote">
                        <span>你刚才选了</span>
                        <b>
                          「<Emphasize text={ans(0)} palette={palette} />」
                        </b>
                      </div>
                      <StepNote s={s} run={run} />
                    </>
                  )}
                </>
              ) : i < 4 ? (
                <>
                  {pair(first[0], first[1], s.who)}
                  {i === 2 && <StepNote s={s} run={run} />}
                  <div className="context">
                    <Emphasize text={s.turn} palette={palette} />
                  </div>
                  {i === 3 && (
                    <>
                      <div className="pickedNote">
                        <span>你刚才选了</span>
                        <b>
                          「<Emphasize text={ans(2)} palette={palette} />」
                        </b>
                      </div>
                      <StepNote s={s} run={run} />
                    </>
                  )}
                </>
              ) : (
                <>
                  {pair(second[0], second[1], s.secondWho || s.who)}
                  <StepNote s={s} run={run} />
                  <div className="context">
                    <Emphasize text={s.last} palette={palette} />
                  </div>
                </>
              )}
              <h3>
                <Emphasize
                  text={i === 0 ? s.question : titles[i]}
                  palette={palette}
                />
              </h3>
              <Choices
                key={s.id + "-" + i}
                texts={options(s, i)}
                palette={palette}
                pick={pick}
              />
              {i > 0 && trail}
              {run.share && !retry && save.mode === "share" && (
                <>
                  <button
                    className="link"
                    onClick={() => void submit(run, true).then(say)}
                  >
                    向作者报告此处卡住（只发题号）
                  </button>
                  <small role="status">{msg}</small>
                </>
              )}
            </div>
          )}
        </>
      )}
      {page === "end" && (
        <>
          {header(s.title)}
          {art}
          <div className="content fade">
            <small>
              {retry ? "回看故事" : "已完成第 " + n + " 篇"}　·　
              {categories[s.category]}
            </small>
            <Outcome s={s} r={run} />
            <Button
              onClick={() => {
                select(0);
                go("voice");
              }}
            >
              没说出口的话 <Icon name="arrow" />
            </Button>
            <small role="status">{msg}</small>
            <ReviewHistory s={s} r={run} />
          </div>
        </>
      )}
      {page === "voice" && (
        <>
          {header("没说出口的话", "end")}
          {art}
          <div className="tabs">
            {reveal.map((name, k) => (
              <button
                key={k}
                aria-pressed={who === k}
                onClick={() => select(k)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="content fade" key={who}>
            <h2>{quote.slice(0, clip)}</h2>
            <p>
              <Emphasize text={quote.slice(clip)} palette={palette} />
            </p>
            <small>这是故事中角色的独白。现实中仍需核实对方的意图。</small>
            <Button onClick={() => go("analysis")}>看逐句解析</Button>
          </div>
        </>
      )}
      {page === "analysis" && (
        <>
          {header("逐句解析", "voice")}
          <div className="content analysis">
            <blockquote>{s.open}</blockquote>
            <p>
              <Emphasize text={s.notes[0]} palette={palette} />
            </p>
            <blockquote>{s.turn}</blockquote>
            <p>
              <Emphasize text={s.notes[1]} palette={palette} />
            </p>
            <section>
              <h3>回到你当时的判断</h3>
              <p>你最初选了「{ans(0)}」</p>
              <p>
                {a[2] === s.evidence
                  ? "你随后选的这条线索，能让事情更清楚。"
                  : "你后来关注的是「" +
                    ans(2) +
                    "」。如果只能再确认一件事，可以换个角度。"}
              </p>
            </section>
            <blockquote>{s.clues[s.evidence]}？</blockquote>
            <section>
              <h3>{a[3] === 1 ? "可以保留的说法" : "换个说法"}</h3>
              <p>{s.second[1][0]}</p>
            </section>
            <ReviewHistory s={s} r={run} />
            {finishRow}
          </div>
        </>
      )}
      {page === "log" && (
        <>
          {header("历史与报告")}
          <div className="content">
            <h3>阶段报告</h3>
            {!stage ? (
              <p>再完成 {4 - (n % 4)} 篇，就能回顾这一组选择。</p>
            ) : (
              Array.from({ length: stage }, (_, i) => stage - i - 1).map(
                (j) => (
                  <button
                    className="line"
                    key={j}
                    onClick={() => {
                      showReport(j);
                      go("report");
                    }}
                  >
                    第 {pad(j + 1)} 组 · 第 {4 * j + 1}–{4 * j + 4} 篇
                    <Icon name="next" />
                  </button>
                ),
              )
            )}
            <h3>读过的故事</h3>
            {n ? (
              h.map(record).reverse()
            ) : (
              <p>完成故事后，可以在这里重新选择。</p>
            )}
            <Button onClick={() => start()}>
              {active ? "继续未完故事" : "随机抽一篇"}
            </Button>
          </div>
        </>
      )}
      {page === "report" && (
        <>
          {header("阶段报告", "log", pad(report + 1))}
          <div className="content">
            <h2>
              四段对话里的你<span>。</span>
            </h2>
            <p>
              只回顾这四篇的第一次选择。角色的想法和你的回答，都不能替现实中的人下结论。
            </p>
            <StageResult group={group} />
            {summary(group).map(([title, stat, tip, example]) => (
              <section key={title}>
                <h3>{title}</h3>
                <b>{stat}</b>
                <blockquote>{example.answer}</blockquote>
                <small>《{example.name}》 · 你的选择</small>
                <p>{tip}</p>
              </section>
            ))}
            {group.map((r, k) => record(r, report * 4 + k))}
            <Button onClick={() => start()}>
              {active ? "继续未完故事" : "再抽一篇"}
            </Button>
            <Button light onClick={() => go("home")}>
              回首页
            </Button>
          </div>
        </>
      )}
      {page === "settings" && (
        <>
          {header("反馈设置")}
          <div className="content">
            <h3>
              {save.mode === "share" && online ? "参与反馈" : "仅在本机体验"}
            </h3>
            <p>
              {online
                ? notice
                : local
                  ? "离线文件不联网，所有回答都留在这个浏览器中。"
                  : "反馈服务尚未启用，所有回答都留在这个浏览器中。"}
            </p>
            {online && (
              <>
                <p>
                  不会补交已开始的故事。关闭后不再发送新记录，已经提交的明细按原期限保留。少量试玩时，即使没有姓名，也可能被辨认。
                </p>
                <Button
                  light
                  onClick={() => chooseShare(save.mode !== "share")}
                >
                  {save.mode === "share" ? "关闭反馈" : "从下一篇起参与反馈"}
                </Button>
              </>
            )}
            <section>
              <h3>本机进度</h3>
              <p>已完成 {n} 篇。清除后将重新抽题，历史和报告也会一起移除。</p>
              {!confirm ? (
                <button className="link" onClick={() => setConfirm(true)}>
                  清除本机进度
                </button>
              ) : (
                <div className="row">
                  <Button light onClick={() => setConfirm(false)}>
                    保留
                  </Button>
                  <Button
                    onClick={() => {
                      stop();
                      update(fresh());
                      go("home");
                    }}
                  >
                    确认清除
                  </Button>
                </div>
              )}
            </section>
            {local && (
              <section>
                <h3>作者工具</h3>
                <p>可直接查看任意故事、节点和结局，不影响个人报告。</p>
                <Button
                  light
                  onClick={() => {
                    location.hash = "debug";
                  }}
                >
                  进入本地调试
                </Button>
              </section>
            )}
          </div>
        </>
      )}
      {debug && page === "debug" && (
        <div className="content">
          <h2>本地调试</h2>
          <p>独立沙盒，不保存也不上传。</p>
          <select
            aria-label="指定故事"
            value={did}
            onChange={(e) => {
              setDid(Number(e.target.value));
              setDgoal(0);
            }}
          >
            {bank.map((x) => (
              <option key={x.id} value={x.id}>
                {x.id} {x.title}
              </option>
            ))}
          </select>
          <section>
            <button
              className="link"
              onClick={() =>
                jump({ id: did, answers: [], share: false }, "quiz")
              }
            >
              跳至 0 · 选择本篇期待
            </button>
            <select
              aria-label="本篇期待"
              value={dgoal}
              onChange={(e) => setDgoal(Number(e.target.value) as Goal)}
            >
              {guide(story(did)).goals.map((g, j) => (
                <option key={j} value={j}>
                  {g}
                </option>
              ))}
            </select>
          </section>
          {path.map((v, k) => (
            <section key={k}>
              <button
                className="link"
                onClick={() =>
                  jump(
                    {
                      id: did,
                      goal: dgoal,
                      answers: path.slice(0, k),
                      share: false,
                    },
                    "quiz",
                  )
                }
              >
                跳至 {k + 1} · {titles[k]}
              </button>
              <select
                aria-label={titles[k]}
                value={v}
                onChange={(e) =>
                  setPath(
                    path.map((x, j) => (j === k ? Number(e.target.value) : x)),
                  )
                }
              >
                {options(story(did), k).map((op, j) => (
                  <option key={j} value={j}>
                    {op}
                  </option>
                ))}
              </select>
            </section>
          ))}
          {story(did).ends.map((x, k) => (
            <Button
              light
              key={k}
              onClick={() =>
                jump(
                  {
                    id: did,
                    goal: dgoal,
                    answers: [...path.slice(0, 4), k],
                    share: false,
                  },
                  "end",
                )
              }
            >
              结局 {k + 1} · {x[0]}
            </Button>
          ))}
          <Button
            onClick={() => {
              location.hash = "";
            }}
          >
            退出调试
          </Button>
        </div>
      )}
    </>
  );
}
function Choices({
  texts,
  palette,
  pick,
}: {
  texts: string[];
  palette: ActorPalette;
  pick: (x: number) => void;
}) {
  const [order] = useState(() => shuffle(texts.map((_, i) => i)));
  return (
    <div className="choices">
      {order.map((k) => (
        <button key={k} onClick={() => pick(k)}>
          <Emphasize text={texts[k]} palette={palette} />
        </button>
      ))}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
