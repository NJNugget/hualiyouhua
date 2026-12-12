import catalogue from "./catalogue.json" with { type: "json" };
const repo = "https://api.github.com/repos/NJNugget/hualiyouhua-feedback";
const source = "https://njnugget.github.io";
const cors = {
  "Access-Control-Allow-Origin": source,
  Vary: "Origin",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
type Report = {
  version: string;
  story: number;
  consent: true;
  answers?: number[];
  stuck?: number;
};
function valid(r: Report) {
  if (
    !r ||
    r.consent !== true ||
    r.version !== catalogue.version ||
    !Number.isInteger(r.story) ||
    !catalogue.stories[r.story - 1] ||
    Object.keys(r).length !== 4
  )
    return false;
  if ("answers" in r)
    return (
      Array.isArray(r.answers) &&
      r.answers.length === 5 &&
      r.answers.every(
        (x, i) =>
          Number.isInteger(x) &&
          x >= 0 &&
          x < catalogue.stories[r.story - 1].options[i].length,
      )
    );
  return Number.isInteger(r.stuck) && r.stuck! >= 0 && r.stuck! < 5;
}
export function makeHandler(token: string, request: typeof fetch = fetch) {
  let reset = 0,
    remaining = 0;
  return async (req: Request) => {
    const response = (status: number) =>
      Response.json({ ok: status === 201 }, { status, headers: cors });
    if (req.headers.get("origin") !== source) return response(403);
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return response(405);
    if (!token) return response(503);
    if (
      req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      Number(req.headers.get("content-length")) > 512
    )
      return response(400);
    let data: Report;
    try {
      const raw = await req.text();
      if (raw.length > 512) return response(413);
      data = JSON.parse(raw);
      if (!valid(data)) return response(400);
    } catch {
      return response(400);
    }
    if (Date.now() > reset) {
      reset = Date.now() + 60000;
      remaining = 20;
    }
    if (remaining-- <= 0) return response(429);
    const item = catalogue.stories[data.story - 1];
    const lines = data.answers
      ? data.answers
          .map((x, i) => i + 1 + ". " + item.options[i][x])
          .concat("", "结局 · " + item.ends[data.answers[4]])
      : ["卡在第 " + (data.stuck! + 1) + " 题（未发送答案）"];
    const body = [
      "**" + item.title + "** · v" + data.version,
      "",
      ...lines,
      "",
      "<!--hlyh:" + JSON.stringify(data) + "-->",
    ].join("\n");
    const headers = {
      Authorization: "Bearer " + token,
      "User-Agent": "hualiyouhua-feedback",
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    };
    try {
      const info = await request(repo, {
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(2800),
      });
      if (!info.ok || (await info.json()).private !== true)
        return response(503);
      const sent = await request(repo + "/issues/1/comments", {
        method: "POST",
        headers,
        body: JSON.stringify({ body }),
        redirect: "error",
        signal: AbortSignal.timeout(4000),
      });
      return response(sent.status === 201 ? 201 : 502);
    } catch {
      return response(502);
    }
  };
}
