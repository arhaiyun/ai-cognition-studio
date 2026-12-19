// node scripts/media-loop-ams.mjs <slug> [--simulate|--record]
// Local tRPC calls only. Every run owns a fresh SQLite file and Markdown tree.
import { createHash, randomUUID } from "node:crypto";
import { checkReceipts, platforms, saveRate } from "./media-receipts.mjs";
import assert from "node:assert/strict";
import { readdirSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [slug, flag, ...extra] = process.argv.slice(2);
if (!slug || !/^[\p{L}\p{N}][\p{L}\p{N}_.-]*$/u.test(slug) || (flag && !["--simulate","--record"].includes(flag)) || extra.length) {
  throw new Error("Usage: node scripts/media-loop-ams.mjs <slug> [--simulate|--record]");
}
const simulate = flag === "--simulate";
const repo = fileURLToPath(new URL("../", import.meta.url));
const ams = resolve(repo, "../arhaiyun-media-studio");
const input = join(repo, ".private/social-publish", slug);
const record = flag === "--record";
const output = join(input, simulate ? "ams-sim" : record ? "ams-record" : "ams");
assert.equal(realpathSync(input), input, "Refusing symlinked input directory");
const post = JSON.parse(readFileSync(join(input, "post.json"), "utf8"));
const fields = [post.topic, post.brand, post.master, ...platforms.flatMap(p => [post[p]?.title, post[p]?.body])];
if (simulate) fields.push(post.nextTopic);
assert(fields.every(s => typeof s === "string" && s.trim()), "Missing or empty field in post.json");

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
const revision = hash(JSON.stringify({post,assets}));
const feedback = record ? JSON.parse(readFileSync(join(input,"receipts.json"),"utf8")) : null;
const verified = record ? checkReceipts(feedback,post,revision) : null;
if (record) {
  const local = JSON.parse(readFileSync(join(input,"ams","result.json"),"utf8"));
  assert(local.ok && local.revision === revision,"Rebuild and check the local draft before recording");
}
mkdirSync(output, { recursive: true });
assert.equal(realpathSync(output), output, "Refusing symlinked output directory");
const root = mkdtempSync(join(output, "run-"));
process.env.PROJECT_ROOT = root;
process.env.DATABASE_URL = "file:" + join(root, "ams.db");
const server = join(ams, "apps/server");
await import(join(server, "node_modules/tsx/dist/loader.mjs"));
await import(join(ams, "packages/db/src/migrate.ts"));
const { schema } = await import(join(ams, "packages/db/src/index.ts"));
const { appRouter } = await import(join(server, "src/trpc/router.ts"));
const { createContext } = await import(join(server, "src/trpc/context.ts"));
const ctx = createContext();
assert.equal(ctx.projectRoot, root);
const api = appRouter.createCaller(ctx);
const createdAt = new Date().toISOString();
ctx.db.insert(schema.users).values({ id: "owner", name: post.brand, role: "owner", createdAt }).run();
const templates = join(root, "templates/content-package");
cpSync(join(ams, "templates/content-package"), templates, { recursive: true });
// Quote the title in YAML even when it contains punctuation such as ": " or "#".
const brief = join(templates, "brief.md");
writeFileSync(brief, readFileSync(brief, "utf8").replace("topic: {{topic}}", () => "topic: " + JSON.stringify(post.topic)));

const common = { module: "media_practice", targetPlatforms: platforms };
const topic = await api.topic.create({ ...common, title: post.topic, source: "capture" });
const { packageId, mdPath } = await api.topic.promoteToContent({ topicId: topic.id });
if (post.brief) {
  const path = join(root,mdPath,"brief.md");
  const header = readFileSync(path,"utf8").split("\n---\n")[0];
  writeFileSync(path, header.replace(/^source_fragment: .*$/m, () => "source_fragment: "+JSON.stringify(post.source || "post.json"))
    +"\n---\n\n# "+post.topic+"\n\n"+post.brief+"\n");
}
const setStatus = status => api.content.updateStatus({ id: packageId, status });
await api.content.saveMasterText({ packageId, raw: post.master });
const result = {
  mode: simulate ? "simulation" : record ? "manual-record" : "local-drafts", revision, assets, run: basename(root), createdAt,
  topicId: topic.id, packageId, mdPath, platforms: {},
  masterReadback: (await api.content.getMasterText({ packageId }))?.raw === post.master,
  masterReview: await api.review.runCompliance({ text: post.master }),
  cardReview: await api.review.runCompliance({ text: JSON.stringify(post.cards ?? []) }),
};
const drafts = await api.content.listDrafts({ packageId });
for (const p of platforms) {
  const { id: draftId } = drafts.find(d => d.platform === p);
  const raw = `# ${post[p].title}\n\n${post[p].body}`;
  await api.content.saveDraftText({ draftId, raw });
  const { title, deeplink } = await api.publish.buildL1({ draftId });
  const readback = (await api.content.getDraftText({ draftId }))?.raw === raw && title === post[p].title;
  const review = await api.review.runCompliance({ text: raw });
  result.platforms[p] = { draftId, title, deeplink, readback, review };
}
await setStatus("drafted");
const passed = review => review.passed && !review.checks.copyrightPrivacy.warnings.length;
result.ok = result.masterReadback && passed(result.masterReview) && passed(result.cardReview)
  && Object.values(result.platforms).every(p => p.readback && passed(p.review));

if (record) result.platformChecks = verified.receipts;
if (!flag && result.ok) {
  const copy = platforms.map(p => {
    const name = p === "douyin" ? "抖音" : "小红书";
    return "## " + name + "\n\n### " + post[p].title + "\n\n" + post[p].body;
  });
  writeFileSync(join(input,"copy.md"), ["# 双平台图文稿", "署名 · " + post.brand,
    ...copy].join("\n\n")+"\n");
  writeFileSync(join(input,"manifest.json"), JSON.stringify({revision,assets},null,2)+"\n");
}
if ((simulate || verified?.published) && result.ok) {
  await setStatus("reviewed");
  await api.publish.markReady({ packageId });
  for (const p of platforms) {
    const { draftId } = result.platforms[p];
    const r = verified?.receipts[p];
    const accountId = (simulate ? "sim-" : "manual-") + p;
    ctx.db.insert(schema.accounts).values({ id: accountId, name: r?.account ?? "模拟账号", platform: p, createdAt }).run();
    const url = simulate ? `https://${p}.invalid/post/${encodeURIComponent(draftId)}` : r.url ?? null;
    const values = { draftId, accountId, publishedAt: r?.publishedAt ?? createdAt, url };
    // The AMS form requires a URL. Its local database allows a verified private post without one.
    const publication = url
      ? await api.publish.backfill(values)
      : ctx.db.insert(schema.publications).values({
          ...values, id: randomUUID(), platform: p, publishMode: "manual", status: "published"
        }).returning().get();
    const [entry] = await api.publish.calendar();
    const receipt = entry.drafts.find(d => d.id === draftId)?.publication;
    assert.equal(receipt?.url, url);
    assert.equal(receipt.status, "published");
    const observed = { receipt, saveRate: null };
    result.platforms[p][simulate ? "simulation" : "manual"] = observed;
    if (!simulate && !r.metrics) continue;
    const sample = p === "douyin" ? { readsPlays: 200, saves: 6 } : { readsPlays: 100, saves: 8 };
    const {observedAt,...counters} = simulate ? {observedAt:createdAt,...sample} : r.metrics;
    const date = new Date(observedAt).toLocaleDateString("sv-SE",{timeZone:"Asia/Shanghai"});
    await api.publish.recordMetrics({ publicationId: publication.id, date, ...counters });
    const metrics = (await api.publish.listMetrics()).find(m => m.refId === receipt.id);
    for (const [k,v] of Object.entries(counters)) assert.equal(metrics[k], v);
    Object.assign(observed,{metrics,saveRate:saveRate(metrics)});
  }
  // AMS advances the database after its first receipt. Sync Markdown after both.
  if ((await api.content.getById({id:packageId})).status === "ready_to_publish") {
    await setStatus("published");
  } else {
    assert.equal((await api.content.getById({id:packageId})).status, "published");
    ctx.services.content.patchBriefFields(mdPath,{status:"published"});
  }
  if (simulate || verified.reviewable) {
    const recap = platforms.map(p => {
      if (verified?.delivery) {
        const r = verified.receipts[p];
        return [p === "douyin" ? "抖音" : "小红书", r.title, r.managementLabel, r.imageCount+" 张", r.publishedAt].join(" · ");
      }
      const rate = result.platforms[p][simulate ? "simulation" : "manual"].saveRate;
      return p + (simulate ? " 模拟收藏率 " : " 收藏率 ") + (rate == null ? "暂无" : (rate*100).toFixed(1)+"%");
    });
    const title = simulate ? post.nextTopic : feedback.nextTopic;
    const note = simulate ? "# 演练数据，仅核验回流流程" :
      (verified.delivery ? "# 私密发布流程复盘（不评价传播效果）" : "# 后台人工核对记录")+"\n\n"+feedback.observation;
    result.retrospective = [note,...recap,"下一题 · "+title].join("\n\n");
    writeFileSync(join(root, mdPath, "retrospective.md"), result.retrospective+"\n");
    await setStatus("retrospected");
    const next = await api.topic.create({ ...common, title, source: "recycle" });
    result.nextTopic = await api.topic.getById({ id: next.id });
    assert.equal(result.nextTopic?.title, title.trim());
  }
}
result.status = (await api.content.getById({ id: packageId })).status;
const file = join(output, "result.json");
writeFileSync(join(root, "result.json"), JSON.stringify(result, null, 2) + "\n");
cpSync(join(root,"result.json"),join(root,"result.tmp"));
renameSync(join(root, "result.tmp"), file);
console.log(result.mode, result.status, result.ok ? "OK" : "BLOCKED", file);
if (!result.ok) process.exitCode = 1;
