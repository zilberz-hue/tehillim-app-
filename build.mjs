// Build step for Netlify: copies the site to dist/ and minifies the app code
// (HTML, inline CSS/JS, sw.js, insights files) so the deployed source is compact and hard to read.
import { minify as minHtml } from "html-minifier-terser";
import { minify as minJs } from "terser";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const OUT = "dist";
const COPY = ["daf", "siddur", "torah", "md.json", "ml.json", "mz.json", "ra.json", "psalms.json", "parasha.json",
  "logo.png", "icon-192.png", "icon-512.png", "favicon-48.png", "apple-touch-icon.png", "manifest.webmanifest", "stats.html"];
const JS = ["sw.js", "insights.js", "parasha-ins.js"];
const terserOpts = { compress: { passes: 2 }, mangle: true, format: { comments: false } };

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT);
for (const f of COPY) await cp(f, `${OUT}/${f}`, { recursive: true });
for (const f of JS) {
  const r = await minJs(await readFile(f, "utf8"), terserOpts);
  await writeFile(`${OUT}/${f}`, r.code);
}
const html = await minHtml(await readFile("index.html", "utf8"), {
  collapseWhitespace: true, conservativeCollapse: true, removeComments: true,
  minifyCSS: true, minifyJS: terserOpts, keepClosingSlash: true,
});
await writeFile(`${OUT}/index.html`, html);
console.log("built", OUT, html.length, "bytes index.html");
