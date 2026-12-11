import {cp, mkdir, readdir, readFile, rm, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const siteFiles = new Set(["index.html", "manifest.json", "_headers", ".nojekyll"]);
const files = await readdir(root, {withFileTypes: true});

await rm(dist, {recursive: true, force: true});
await mkdir(dist);
for (const file of files) {
  if (file.isFile() && (siteFiles.has(file.name) || /\.(js|css)$/.test(file.name))) {
    await cp(join(root, file.name), join(dist, file.name));
  }
}
await cp(join(root, "assets"), join(dist, "assets"), {recursive: true});

const commit = process.env.COMMIT_REF;
if (process.env.NETLIFY === "true" && /^[0-9a-f]{40}$/.test(commit ?? "")) {
  const headersPath = join(dist, "_headers");
  const headers = await readFile(headersPath, "utf8");
  await writeFile(headersPath, headers.replace(/^\/\*\n/m, "/*\n  X-Night-Garage-Tested-Commit: " + commit + "\n"));
}
