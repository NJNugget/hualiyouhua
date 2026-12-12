import { makeHandler } from "./handler.ts";
Deno.serve(makeHandler(Deno.env.get("FEEDBACK_ISSUES_TOKEN") ?? ""));
