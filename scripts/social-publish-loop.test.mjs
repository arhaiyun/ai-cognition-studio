import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildManifest } from './media-manifest.mjs';

const cli = fileURLToPath(new URL('../labs/social-publish-loop/scripts/loop.mjs', import.meta.url));
const studio = fileURLToPath(new URL('../',import.meta.url));
function fixture(t) {
  const tmp = mkdtempSync(join(tmpdir(),'social-publish-'));
  t.after(()=>rmSync(tmp,{recursive:true,force:true}));
  for (const file of ['scripts/media-manifest.mjs','scripts/media-receipts.mjs','docs/media-post.example.json']) {
    cpSync(join(studio,file),join(tmp,file));
  }
  mkdirSync(join(tmp,'.private/social-publish'),{recursive:true});
  writeFileSync(join(tmp,'.private/social-publish/profile.json'),JSON.stringify({brand:'测试作者'}));
  const run = (...args) => spawnSync(process.execPath,[cli,...args],{
    encoding:'utf8',cwd:tmp,env:{...process.env,AI_COGNITION_STUDIO:tmp}
  });
  const slug = 'test';
  const dir = join(tmp,'.private/social-publish',slug);
  const write = (path,value)=>writeFileSync(join(dir,path),JSON.stringify(value));
  const read = path=>JSON.parse(readFileSync(join(dir,path),'utf8'));
  const init=run('init',slug);
  assert.equal(init.status,0,init.stderr);
  const post=read('post.json');
  assert.equal(post.brand,'测试作者');
  post.topic='单元测试';
  write('post.json',post);
  for (const sub of ['ams','cards']) mkdirSync(join(dir,sub),{recursive:true});
  for (let n=1;n<=4;n++) {
    const bytes=Buffer.alloc(26,n);
    Buffer.from('89504e470d0a1a0a','hex').copy(bytes);
    bytes.writeUInt32BE(1080,16);bytes.writeUInt32BE(1440,20);
    writeFileSync(join(dir,'cards','0'+n+'.png'),bytes);
  }
  const manifest=buildManifest(dir,post);
  write('manifest.json',manifest);
  write('ams/result.json',{...manifest,ok:true,status:'drafted',mode:'local-drafts',masterReadback:true,
    platforms:{douyin:{readback:true},xiaohongshu:{readback:true}}});
  const proof = p=>({revision:manifest.revision,account:post.brand,title:post[p].title,imageCount:4,
    visibility:'仅自己可见',bodyMatches:true,imagesMatch:true,declarationChecked:true,checkedAt:new Date().toISOString(),
    ...(p==='douyin'?{crossPost:false}:{previewVisibility:'仅自己可见'})});
  return {run,slug,dir,post,write,read,manifest,proof};
}

test('默认私密，重复初始化不覆盖，拒绝路径穿越', t=>{
  const {run,slug,read}=fixture(t);
  assert.equal(JSON.parse(run('status',slug).stdout).defaultVisibility,'private');
  assert.notEqual(run('init',slug).status,0);
  assert.equal(read('post.json').topic,'单元测试');
  assert.notEqual(run('init','../other').status,0);
});
test('公开默认值、跨发、账号不符、过期或不一致的预览不能通过',t=>{
  const {run,slug,write,proof}=fixture(t);
  for (const [p,bad] of [['douyin',{visibility:'公开'}],['douyin',{crossPost:true}],['douyin',{account:'其他账号'}],
    ['xiaohongshu',{previewVisibility:'公开可见'}],['xiaohongshu',{checkedAt:'2001-01-01T00:00:00Z'}],
    ['xiaohongshu',{bodyMatches:false}],['douyin',{revision:'old'}],['douyin',{imageCount:3}]]) {
    write('check-'+p+'.json',{...proof(p),...bad});
    assert.notEqual(run('reserve',slug,p).status,0);
  }
});
test('预留最多一次，审核中不重投，另一端独立，不改已有回执',t=>{
  const {run,slug,write,read,proof,manifest,post}=fixture(t);
  for(const p of ['douyin','xiaohongshu'])write('check-'+p+'.json',proof(p));
  const first=run('reserve',slug,'douyin');
  assert.equal(first.status,0,first.stderr);
  assert.notEqual(run('reserve',slug,'douyin').status,0);
  const pending={revision:manifest.revision,platforms:{xiaohongshu:{account:post.brand,title:post.xiaohongshu.title,status:'pending',checkedAt:new Date().toISOString()}}};
  write('receipts.json',pending);
  assert.notEqual(run('reserve',slug,'xiaohongshu').status,0);
  assert.deepEqual(read('receipts.json'),pending);
  assert.deepEqual(JSON.parse(run('status',slug).stdout).platforms,{douyin:'reserved',xiaohongshu:'pending'});
  assert.notEqual(run('prepare',slug).status,0);
});
test('图片或正文变更后旧核对失效',t=>{
  const {run,slug,write,post,proof,dir}=fixture(t);
  write('check-douyin.json',proof('douyin'));
  write('post.json',{...post,brand:'其他'});
  assert.notEqual(run('reserve',slug,'douyin').status,0);
  write('post.json',post);
  writeFileSync(join(dir,'cards/04.png'),'changed');
  assert.notEqual(run('reserve',slug,'douyin').status,0);
});

test('模拟复盘不计入真实回执，伪装成回填时失败',t=>{
  const {run,slug,dir,write,manifest}=fixture(t);
  mkdirSync(join(dir,'ams-sim'));
  const simulated={...manifest,mode:'simulation',status:'retrospected',ok:true};
  write('ams-sim/result.json',simulated);
  const state=JSON.parse(run('status',slug).stdout);
  assert.equal(state.simulation,'retrospected');
  assert.equal(state.recorded,null);
  assert.deepEqual(state.platforms,{douyin:'new',xiaohongshu:'new'});
  assert.deepEqual(state.actualVisibility,{douyin:null,xiaohongshu:null});
  mkdirSync(join(dir,'ams-record'));
  write('ams-record/result.json',simulated);
  assert.notEqual(run('status',slug).status,0);
});

test('已回填私密投稿即使无预留也不重投，不允许降级或删除回执',t=>{
  const {run,slug,dir,write,proof,manifest,post}=fixture(t);
  const now=new Date().toISOString();
  const r={account:post.brand,title:post.douyin.title,status:'published',checkedAt:now,
    publishedAt:now,visibility:'private',imageCount:4,managementLabel:'私密'};
  const feedback={revision:manifest.revision,reviewKind:'delivery',platforms:{douyin:r}};
  write('check-douyin.json',proof('douyin'));
  write('receipts.json',feedback);
  mkdirSync(join(dir,'ams-record'));
  write('ams-record/result.json',{...manifest,mode:'manual-record',ok:true,status:'drafted',platformChecks:feedback.platforms});
  const state=JSON.parse(run('status',slug).stdout);
  assert.equal(state.actualVisibility.douyin,'private');
  assert.equal(state.platforms.douyin,'published');
  assert.notEqual(run('reserve',slug,'douyin').status,0);
  feedback.platforms.douyin={account:r.account,title:r.title,status:'draft',checkedAt:now};
  write('receipts.json',feedback);
  assert.notEqual(run('reserve',slug,'douyin').status,0);
  rmSync(join(dir,'receipts.json'));
  assert.notEqual(run('reserve',slug,'douyin').status,0);
});

test('公开覆盖仅限本次指明的单端，不能从核对文件推断授权',t=>{
  const {run,slug,write,read,proof}=fixture(t);
  for (const p of ['douyin','xiaohongshu']) {
    write('check-'+p+'.json',{...proof(p),visibility:'公开可见',previewVisibility:'公开可见'});
  }
  assert.notEqual(run('reserve',slug,'douyin').status,0);
  assert.equal(run('reserve',slug,'douyin','--public').status,0);
  assert.equal(read('reserve-douyin.json').visibility,'public');
  assert.notEqual(run('reserve',slug,'xiaohongshu').status,0);
  assert.equal(JSON.parse(run('status',slug).stdout).defaultVisibility,'private');
});
