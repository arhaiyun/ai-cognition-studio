import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { join } from "node:path";

// The same revision binds local drafts, preflight checks and receipts.
export function buildManifest(input, post) {
  const hash = data => createHash("sha256").update(data).digest("hex");
  const assets = (post.cards ?? []).map(({label},i) => {
    const file = String(i+1).padStart(2,"0")+".png";
    const bytes = readFileSync(join(input,"cards",file));
    assert.equal(bytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
    assert.equal(bytes.readUInt32BE(16),1080);
    assert.equal(bytes.readUInt32BE(20),1440);
    return {file,label,size:bytes.length,sha256:hash(bytes)};
  });
  if (assets.length) {
    const files = readdirSync(join(input,"cards")).filter(f=>f.endsWith(".png")).sort();
    assert.deepEqual(files,assets.map(a=>a.file),"Remove stale cards before upload");
    assert.equal(new Set(assets.map(a=>a.sha256)).size,assets.length,"Duplicate card");
  }
  return {revision:hash(JSON.stringify({post,assets})),assets};
}
