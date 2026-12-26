import {execFile} from "node:child_process";
import {mkdir, readFile, rename, rm, stat} from "node:fs/promises";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";
import {comparisonPlan} from "../data/prototype-comparisons.mjs";

const curl = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const candidates = comparisonPlan.filter(item => item.photo);
const limit = args.length ? new Set(args) : new Set(candidates.map(item => item.slug));
const known = new Set(candidates.map(item => item.slug));
if ([...limit].some(slug => !known.has(slug))) {
  console.error("未知待采集 ID；请从 data/prototype-comparisons.mjs 选择。");
  process.exit(1);
}

for (const {slug, photo} of candidates.filter(item => limit.has(item.slug))) {
  const target = join(root, photo.path);
  if (await stat(target).catch(error => { if (error.code !== "ENOENT") throw error; })) {
    console.log(slug + "：本地原图已存在，跳过");
    continue;
  }
  await mkdir(dirname(target), {recursive: true});
  const temporary = target + "." + process.pid + ".part";
  const fileName = new URL(photo.url).pathname.split("/File:")[1];
  // This is Commons' ordinary public original-file endpoint. curl respects the
  // caller's HTTPS_PROXY; do not retry refused/rate-limited requests.
  const address = "https://commons.wikimedia.org/wiki/Special:FilePath/" + fileName;
  try {
    const {stdout} = await curl("curl", [
      "--silent", "--show-error", "--fail", "--location", "--max-redirs", "3",
      "--proto", "=https", "--proto-redir", "=https", "--connect-timeout", "10",
      "--max-time", "90", "--max-filesize", "25000000", "--user-agent", "Night-Garage/1.0 (Commons photo link; local personal build)",
      "--write-out", "%{url_effective}", "--output", temporary, address,
    ]);
    if (new URL(stdout).hostname !== "upload.wikimedia.org") throw new Error("未返回 Wikimedia 原图");
    const bytes = await readFile(temporary);
    if (bytes.length < 1000 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      throw new Error("未返回 JPEG 原图");
    }
    await rename(temporary, target);
    console.log(slug + "：原图已入库");
  } catch (error) {
    console.error(slug + "：下载失败，已停止：" + (error.stderr?.trim() || error.message));
    process.exitCode = 1;
    break;
  } finally {
    await rm(temporary, {force: true});
  }
}
