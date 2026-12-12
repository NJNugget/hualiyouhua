import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../supabase/functions/feedback/handler";
const sample = {
  story: 31,
  version: "1.0.0",
  consent: true,
  answers: [1, 2, 0, 1, 1],
};
const payload = (obj: unknown, origin = "https://njnugget.github.io") =>
  new Request("http://localhost/feedback", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(obj),
  });
test("only approved, complete paths and fault indices, no user-supplied text", async () => {
  const calls: string[] = [];
  const run = makeHandler("test", async (url, init) => {
    if (!init?.body) return Response.json({ private: true });
    assert.ok(String(url).endsWith("/hualiyouhua-feedback/issues/1/comments"));
    calls.push(JSON.parse(String(init.body)).body);
    return Response.json({}, { status: 201 });
  });
  for (const r of [
    { consent: false },
    { story: 37 },
    { answers: [1, 2, 2, 1, 1] },
    { answers: [1, 2, 0] },
    { name: "privacy" },
    { version: "none" },
  ])
    assert.equal((await run(payload({ ...sample, ...r }))).status, 400);
  assert.equal((await run(payload(sample, "https://example.com"))).status, 403);
  assert.equal(calls.length, 0);
  assert.equal((await run(payload(sample))).status, 201);
  assert.match(calls[0], /他一直都对我很好/);
  assert.match(calls[0], /他把你介绍给另一位同行/);
  assert.equal(
    (
      await run(
        payload({ version: "1.0.0", consent: true, story: 1, stuck: 0 }),
      )
    ).status,
    201,
  );
  assert.ok(!calls[1].includes("answers"));
});
test("no outbound submission to a public repository", async () => {
  let calls = 0;
  const run = makeHandler("test", async () => {
    calls++;
    return Response.json({ private: false });
  });
  assert.equal((await run(payload(sample))).status, 503);
  assert.equal(calls, 1);
  assert.equal((await makeHandler("")(payload(sample))).status, 503);
});
