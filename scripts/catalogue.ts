import { bank, options, version } from "../src/engine";
import { writeFileSync } from "node:fs";
writeFileSync(
  "supabase/functions/feedback/catalogue.json",
  JSON.stringify(
    {
      version,
      stories: bank.map((s) => ({
        title: s.title,
        options: Array.from({ length: 5 }, (_, i) => options(s, i)),
        ends: s.ends.map((t) => t[1]),
      })),
    },
    null,
    2,
  ) + "\n",
);
