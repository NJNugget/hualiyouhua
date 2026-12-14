import { build } from "vite";
import fs from "node:fs";
const offline = process.argv.includes("--offline");
if (!offline)
  await build({
    base: "./",
    define: { "import.meta.env.VITE_SPECIAL": '""' },
    build: { outDir: "docs", emptyOutDir: true },
  });

async function buildSingle(targetPath, special = "") {
  const { output } = await build({
    base: "./",
    define: {
      "import.meta.env.VITE_FEEDBACK": '""',
      "import.meta.env.VITE_SPECIAL": JSON.stringify(special),
    },
    build: {
      modulePreload: false,
      assetsInlineLimit: Infinity,
      write: false,
      cssCodeSplit: false,
      rollupOptions: { output: { inlineDynamicImports: true, format: "iife" } },
    },
  });
  const css = output.find((e) => e.fileName.endsWith(".css")).source;
  const code = output.find((e) => e.type === "chunk").code;
  const html = fs
    .readFileSync("index.html", "utf8")
    .replace(
      "</head>",
      () =>
        "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'\"><style>" +
        css +
        "</style></head>",
    )
    .replace(
      /<script .*?<\/script>/,
      () =>
        "<script>" + code.replace(/<\/script/gi, "<\\/script") + "</script>",
    );
  fs.mkdirSync("dist", { recursive: true });
  fs.writeFileSync(targetPath, html);
}

await buildSingle("dist/话里有话.html");
await buildSingle("dist/话里有话-情感试玩版.html", "love");
