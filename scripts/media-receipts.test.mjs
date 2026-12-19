import { test } from "node:test";
import assert from "node:assert/strict";
import { checkReceipts, saveRate } from "./media-receipts.mjs";

const checkedAt = "2025-06-01T18:00:00+08:00";
const draft = { title: "标题", account: "测试", status:"draft", checkedAt };
const live = { ...draft, status:"published", visibility:"public", publishedAt:checkedAt };
const dy = { ...live, url:"https://www.douyin.com/note/12345678" };
const xhs = { ...live, url:"https://www.xiaohongshu.com/explore/0123456789abcdef01234567" };
const post = { douyin:draft, xiaohongshu:draft };
const metrics = { observedAt:checkedAt, readsPlays:40, saves:3 };
const check = (douyin,xiaohongshu,extra={}) => checkReceipts({
  platforms:{douyin,...(xiaohongshu && {xiaohongshu})}, revision:"current", ...extra
},post,"current");

test("草稿、审核中和单端发布不会触发整包发布", () => {
  for (const x of [draft, {...draft,status:"pending"}, undefined]) assert(!check(dy,x).published);
  assert.throws(()=>check({...draft,metrics}));
  assert.throws(()=>check({...draft,url:dy.url}));
});
test("拒绝错稿、错平台、模拟地址、带查询凭证的链接和异常时间", () => {
  assert.throws(()=>check(dy,xhs,{revision:"old"}));
  for (const bad of [{title:"别的稿"}, {url:xhs.url}, {url:"https://douyin.invalid/post/1"},
    {url:dy.url+"?x=1"}, {publishedAt:"2100-01-01T00:00:00Z"}]) assert.throws(()=>check({...dy,...bad}));
});
test("两端已发与有实测反馈分开记录", () => {
  assert(check(dy,xhs).published);
  assert(!check(dy,{...xhs,metrics}).reviewable);
  const both = [{...dy,metrics},{...xhs,metrics}];
  assert.throws(()=>check(...both));
  assert(check(...both,{observation:"阅读反馈",nextTopic:"下一题"}).reviewable);
});
test("空指标不当零，拒绝负数和无效快照", () => {
  assert.equal(saveRate({readsPlays:10}),null);
  assert.equal(saveRate({readsPlays:0,saves:0}),null);
  assert.equal(saveRate(metrics),0.075);
  assert.equal(saveRate({readsPlays:10,saves:0}),0);
  for (const bad of [{readsPlays:-1},{saves:0.1},{observedAt:"2025-05-01T00:00:00Z"}])
    assert.throws(()=>check({...dy, metrics:{...metrics,...bad}}));
});
