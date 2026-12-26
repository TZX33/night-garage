import {createHash} from "node:crypto";
import {cp, mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, extname, join} from "node:path";
import {chromium} from "@playwright/test";

export const contentHash = bytes => createHash("sha256").update(bytes).digest("hex").slice(0, 20);
export const browserLaunch = process.env.NIGHT_GARAGE_SINGLE_PROCESS ?
  {args: ["--single-process", "--no-zygote", "--disable-gpu"]} : {};

const mime = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"};

export function addPrototypeImages(comparisons, imageWidths, originals) {
  for (const {ready, photo} of comparisons) {
    if (!ready) continue;
    imageWidths.set(photo.path, [400, 640, 960, 1440, 1920]);
    originals.add(photo.path);
  }
}

export async function buildImages(root, dist, imageWidths, originals) {
  // Use the Chromium already installed for tests. No platform-specific image binaries or remote inputs.
  const browser = await chromium.launch(browserLaunch);
  const images = new Map();
  const written = new Set();
  try {
    const page = await browser.newPage();
    async function convert(path, widths) {
      const bytes = await readFile(join(root, path));
      const result = await page.evaluate(async ({encoded, type, widths}) => {
        const binary = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
        const objectUrl = URL.createObjectURL(new Blob([binary], {type}));
        const image = new Image();
        image.src = objectUrl;
        const variants = [];
        try {
          await image.decode();
          const width = image.naturalWidth;
          const height = image.naturalHeight;
          for (const size of new Set(widths.map(w => Math.min(w, width)))) {
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = Math.max(1, Math.round(height * size / width));
            const context = canvas.getContext("2d");
            context.imageSmoothingQuality = "high";
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.88));
            if (blob?.type !== "image/webp") throw new Error("WebP encoding unavailable");
            variants.push([size, (await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(blob);
            })).split(",")[1]]);
          }
          return {width, height, variants};
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      }, {encoded: bytes.toString("base64"), type: mime[extname(path).toLowerCase()], widths}).catch(error => {
        throw new Error("无法生成 WebP 派生图：" + path, {cause: error});
      });
      const variants = await Promise.all(result.variants.map(async ([size, data]) => {
        const buffer = Buffer.from(data, "base64");
        const hash = contentHash(buffer);
        if (!written.has(hash)) {
          written.add(hash);
          await writeFile(join(dist, "static", hash + ".webp"), buffer);
        }
        return [size, hash];
      }));
      images.set(path, ["/" + path, result.width, result.height, variants]);
    }

    const pending = [...imageWidths];
    for (let offset = 0; offset < pending.length; offset += 6) {
      await Promise.all(pending.slice(offset, offset + 6).map(([path, widths]) => convert(path, widths)));
    }
  } finally {
    await browser.close();
  }
  // These files are never resized, renamed or re-encoded; they are the viewer's source.
  await Promise.all([...originals].map(async path => {
    const target = join(dist, path);
    await mkdir(dirname(target), {recursive: true});
    await cp(join(root, path), target);
  }));
  return images;
}
