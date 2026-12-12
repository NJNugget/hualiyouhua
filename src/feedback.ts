import { version, type Run } from "./engine";
const url = import.meta.env.VITE_FEEDBACK || "";
export const online =
  location.protocol !== "file:" &&
  (/^https:\/\/[a-z0-9-]+\.supabase\.co\/functions\/v1\/feedback$/.test(url) ||
    (import.meta.env.DEV && url === "/mock"));
let active = new Set<AbortController>();
export function stop() {
  active.forEach((c) => c.abort());
  active.clear();
}
export async function submit(r: Run, problem = false) {
  if (!online || !r.share) return "仅保存在本机";
  const controller = new AbortController();
  active.add(controller);
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        version,
        consent: true,
        story: r.id,
        ...(problem ? { stuck: r.answers.length } : { answers: r.answers }),
      }),
      signal: controller.signal,
    });
    if (!response.ok || !(await response.json()).ok) throw Error();
    return problem ? "已报告当前节点，未发送答案" : "本篇反馈已提交";
  } catch {
    return "未确认提交成功，进度仍在本机";
  } finally {
    clearTimeout(timeout);
    active.delete(controller);
  }
}
