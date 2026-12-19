import assert from "node:assert/strict";

export const platforms = ["douyin", "xiaohongshu"];
const patterns = {
  douyin: /^https:\/\/(?:www\.)?douyin\.com\/(?:note|video)\/\d+\/?$/,
  xiaohongshu: /^https:\/\/(?:www\.)?xiaohongshu\.com\/(?:explore|discovery\/item)\/[0-9a-f]{24}\/?$/i
};

function timestamp(s) {
  assert(typeof s === "string" && /^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/.test(s)
    && Date.parse(s) <= Date.now(), "Use an ISO timestamp with timezone, not a future date");
  return Date.parse(s);
}

// A creator draft, a review queue entry and a published post are distinct.
// Only the last can be backfilled. Hold the batch until both platforms qualify.
export function checkReceipts(input, post, revision) {
  assert.equal(input.revision, revision, "Receipt is for a different revision");
  const receipts = input.platforms;
  assert(receipts && Object.keys(receipts).length && Object.keys(receipts).every(p => platforms.includes(p)));
  for (const [p, r] of Object.entries(receipts)) {
    assert(["draft", "pending", "published"].includes(r.status));
    assert(typeof r.account === "string" && r.account.trim());
    assert.equal(r.title, post[p].title, "Creator title mismatch");
    const checked = timestamp(r.checkedAt);
    if (r.status !== "published") {
      assert(!r.url && !r.metrics && !r.publishedAt, "A draft or pending review has no publication receipt");
      continue;
    }
    assert(["public","private"].includes(r.visibility));
    // A locked post may be visible only in the owner's management list.
    if (r.visibility === "private" && (r.url == null || input.reviewKind === "delivery")) {
      assert.equal(r.account, post.brand);
      assert(["私密","仅自己可见","仅我可见"].includes(r.managementLabel));
      assert(Number.isInteger(r.imageCount) && r.imageCount > 0 && r.imageCount === post.cards?.length);
    }
    if (r.visibility === "public" || r.url != null) {
      assert(typeof r.url === "string" && patterns[p].test(r.url), "Use a canonical post URL without tracking or authentication parameters");
    }
    assert(timestamp(r.publishedAt) <= checked);
    if (!r.metrics) continue;
    const observed = timestamp(r.metrics.observedAt);
    assert(timestamp(r.publishedAt) <= observed && observed <= checked);
    for (const [k,v] of Object.entries(r.metrics)) {
      if (k === "observedAt") continue;
      assert(["readsPlays","views","likes","comments","shares","saves","newFollowers"].includes(k));
      assert(Number.isSafeInteger(v) && v >= 0, "Counters must be non-negative integers");
    }
    assert(Object.keys(r.metrics).length > 1, "Omit metrics until a counter is available");
  }
  const published = platforms.every(p => receipts[p]?.status === "published");
  const delivery = input.reviewKind === "delivery";
  if (delivery) assert(Object.values(receipts).every(r => r.status !== "published" || r.visibility === "private"));
  const reviewable = published && (delivery || platforms.every(p => receipts[p].metrics));
  if (reviewable) {
    assert(typeof input.observation === "string" && input.observation.trim(), "Add an observation from the reports");
    assert(typeof input.nextTopic === "string" && input.nextTopic.trim(), "Add a topic based on the observation");
  }
  return { receipts, published, reviewable, delivery };
}

export function saveRate({ readsPlays, saves }) {
  return readsPlays > 0 && saves != null ? saves / readsPlays : null;
}
