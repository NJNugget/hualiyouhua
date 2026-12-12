import { build } from "vite";
import fs from "node:fs";
const offline = process.argv.includes("--offline");
if (!offline)
  await build({ base: "./", build: { outDir: "docs", emptyOutDir: true } });
const { output } = await build({
  base: "./",
  define: { "import.meta.env.VITE_FEEDBACK": '""' },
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
    () => "<script>" + code.replace(/<\/script/gi, "<\\/script") + "</script>",
  );
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/话里有话.html", html);
