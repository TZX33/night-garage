import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";

const STORE_NAME = "night-garage-cloud-v1";
const MAX_BODY_BYTES = 512 * 1024; // 512 KB cap for text-only records (no large screenshots)
const CODE_PATTERN = /^NG-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function normalizeCode(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

function blobKeyFor(code) {
  // Never store the raw recovery code as a blob key or log it.
  const digest = createHash("sha256").update("ng-v1:" + code).digest("hex");
  return "vault/" + digest;
}

function isValidRecordsPayload(records) {
  if (!records || typeof records !== "object" || Array.isArray(records) || records.version !== 1) return false;
  const cols = ["garage", "tips", "references", "wishlist", "armory", "weaponWishlist"];
  return cols.some(k => Array.isArray(records[k]));
}

function conflictResponse(existing, etag) {
  return jsonResponse({
    ok: false,
    conflict: true,
    remoteRevision: Number(existing?.revision) || 1,
    remoteUpdatedAt: existing?.updatedAt || null,
    remoteRecords: existing?.records || null,
    remoteEtag: etag || null,
    error: "云端存在更新版本的档案，请先合并恢复后再同步。",
  }, 409);
}

export function createCloudBackupHandler(getStoreFn = () => getStore({ name: STORE_NAME, consistency: "strong" })) {
  return async function handleCloudBackup(req) {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204 });
    }
    if (req.method !== "POST") {
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
    }

    let rawText = "";
    try {
      rawText = await req.text();
    } catch {
      return jsonResponse({ ok: false, error: "Invalid request body" }, 400);
    }
    if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
      return jsonResponse({ ok: false, error: "文字存档超过 512 KB 云端上限，请使用本地文件导出备份。" }, 413);
    }

    let body;
    try {
      body = JSON.parse(rawText);
    } catch {
      return jsonResponse({ ok: false, error: "Malformed JSON" }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
    }

    const action = typeof body.action === "string" ? body.action : "";
    if (action === "ping") {
      return jsonResponse({ ok: true, service: "night-garage-cloud", version: 1 });
    }

    const headerCode = req.headers.get("x-ng-recovery-code");
    const rawCode = typeof headerCode === "string" && headerCode ? headerCode : body.code;
    const code = normalizeCode(rawCode);
    if (!CODE_PATTERN.test(code)) {
      return jsonResponse({ ok: false, error: "恢复码格式无效，请检查完整粘贴（格式 NG-XXXX-XXXX-XXXX-XXXX）。" }, 400);
    }

    let store;
    try {
      store = getStoreFn();
    } catch {
      return jsonResponse({ ok: false, error: "云备份存储暂不可用，请稍后重试。" }, 502);
    }
    const key = blobKeyFor(code);

    if (action === "pull") {
      try {
        const entry = await store.getWithMetadata(key, { type: "json", consistency: "strong" });
        const existing = entry?.data;
        if (!existing || !existing.records) {
          return jsonResponse({ ok: false, notFound: true, error: "云端未找到该恢复码对应的档案，请核对恢复码是否正确。" }, 404);
        }
        return jsonResponse({
          ok: true,
          revision: Number(existing.revision) || 1,
          updatedAt: existing.updatedAt || null,
          etag: entry.etag || null,
          records: existing.records,
          historyCount: Array.isArray(existing.history) ? existing.history.length : 0,
        });
      } catch {
        return jsonResponse({ ok: false, error: "云端读取失败，请稍后重试。" }, 502);
      }
    }

    if (action === "push") {
      const incoming = body.records;
      const baseRevision = body.baseRevision === undefined ? 0 : body.baseRevision;
      const force = body.force === true;
      if (typeof baseRevision !== "number" || !Number.isInteger(baseRevision) || baseRevision < 0) {
        return jsonResponse({ ok: false, error: "无效的版本号参数。" }, 400);
      }
      if (body.force !== undefined && typeof body.force !== "boolean") {
        return jsonResponse({ ok: false, error: "无效的覆盖标志参数。" }, 400);
      }
      if (!isValidRecordsPayload(incoming)) {
        return jsonResponse({ ok: false, error: "档案结构无效，已拒绝写入。" }, 400);
      }

      try {
        const entry = await store.getWithMetadata(key, { type: "json", consistency: "strong" });
        const existing = entry?.data || null;
        const currentRev = Number(existing?.revision) || 0;

        // Require exact revision match for both normal push and confirmed overwrite (so force can never blindly overwrite an unseen newer revision)
        if (existing && baseRevision !== currentRev) {
          return conflictResponse(existing, entry?.etag);
        }

        const history = Array.isArray(existing?.history) ? existing.history.slice(0, 2) : [];
        if (existing?.records) {
          history.unshift({
            revision: currentRev,
            updatedAt: existing.updatedAt || null,
            records: existing.records,
          });
        }

        const nextRev = currentRev + 1;
        const nowIso = new Date().toISOString();
        const nextBlob = {
          revision: nextRev,
          updatedAt: nowIso,
          records: incoming,
          history: history.slice(0, 3),
        };

        const writeOptions = existing && entry?.etag
          ? { onlyIfMatch: entry.etag }
          : { onlyIfNew: true };

        const writeResult = await store.setJSON(key, nextBlob, writeOptions);
        if (!writeResult?.modified) {
          // Concurrent write won the race — re-read with strong consistency and return 409
          const latest = await store.getWithMetadata(key, { type: "json", consistency: "strong" });
          if (latest?.data?.records) {
            return conflictResponse(latest.data, latest.etag);
          }
          return jsonResponse({ ok: false, conflict: true, error: "云端同步并发冲突，请重试。" }, 409);
        }

        return jsonResponse({
          ok: true,
          revision: nextRev,
          updatedAt: nowIso,
          etag: writeResult.etag || null,
          forced: force,
        });
      } catch {
        return jsonResponse({ ok: false, error: "云端写入失败，本地记录未受影响。" }, 502);
      }
    }

    return jsonResponse({ ok: false, error: "Unknown action" }, 400);
  };
}

export default createCloudBackupHandler();

export const config = {
  path: "/api/cloud-backup",
};
