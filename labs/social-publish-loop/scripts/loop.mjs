// Local orchestration only. Only the operator in the official editor can submit.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const usage = 'loop.mjs init <slug> [brand] | prepare|status|simulate|record <slug> | reserve <slug> douyin|xiaohongshu [--public]';
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const create = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2)+'\n', {flag:'wx', mode:0o600});

function findStudio() {
  const configured = process.env.AI_COGNITION_STUDIO;
  const roots = configured ? [configured] : [
    fileURLToPath(new URL('../../../', import.meta.url)), process.cwd(), join(homedir(),'github/ai-cognition-studio')
  ];
  const root = roots.find(dir => existsSync(join(dir,'scripts/media-manifest.mjs')) &&
    existsSync(join(dir,'docs/media-post.example.json')));
  assert(root, '请将 AI_COGNITION_STUDIO 设为 ai-cognition-studio 仓库的绝对路径');
  return realpathSync(root);
}

async function main([command, slug, arg, flag, ...rest]) {
  if (command === '--help') return console.log(usage);
  assert(['init','status','prepare','simulate','reserve','record'].includes(command) &&
    slug && /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(slug) && !rest.length, usage);
  const repo = findStudio();
  const fromStudio = file => import(pathToFileURL(join(repo,'scripts',file)));
  const { platforms, checkReceipts } = await fromStudio('media-receipts.mjs');
  const { buildManifest } = await fromStudio('media-manifest.mjs');
  if (command === 'reserve') assert(platforms.includes(arg) && [undefined,'--public'].includes(flag), usage);
  else assert(flag === undefined && (command === 'init' || arg === undefined), usage);

  const root = join(repo,'.private/social-publish');
  const dir = join(root,slug);
  const file = name => join(dir,name);
  const optional = name => existsSync(file(name)) ? read(file(name)) : undefined;
  const lock = p => 'reserve-'+p+'.json';
  const example = read(join(repo,'docs/media-post.example.json'));
  if (command === 'init') {
    mkdirSync(root,{recursive:true,mode:0o700});
    assert.equal(realpathSync(root),root,'批次目录不能是符号链接');
    const profile = join(root,'profile.json');
    const brand = arg ?? (existsSync(profile) ? read(profile).brand : example.brand);
    assert(typeof brand === 'string' && brand.trim() && !brand.startsWith('--'), '请指定署名');
    example.brand = brand.trim();
    for (const p of platforms) example[p].body += '\n\n图文 · '+example.brand;
    mkdirSync(dir,{mode:0o700});
    create(file('post.json'),example);
    return console.log(file('post.json'));
  }
  assert.equal(realpathSync(dir),dir,'批次目录不能是符号链接');
  const post = read(file('post.json'));
  const run = (bin, args) => {
    const child = spawnSync(bin,args,{cwd:repo,stdio:'inherit'});
    if (child.error) throw child.error;
    assert.equal(child.status,0,'本地执行失败，请检查上方输出，勿沿用旧产物');
  };
  const hasHistory = ['receipts.json','ams-record/result.json', ...platforms.map(lock)].some(f => existsSync(file(f)));
  if (command === 'prepare') {
    assert(!hasHistory, '已有提交预留或回执，请先核对状态，禁止覆盖');
    return run('bash',['scripts/prepare-media.sh',slug]);
  }

  const local = optional('ams/result.json');
  const manifest = optional('manifest.json');
  let revision;
  if (local || manifest || hasHistory || command !== 'status') {
    const current = buildManifest(dir,post);
    revision = current.revision;
    assert.equal(current.assets.length,4,'需要四张图片');
    assert.deepEqual(manifest,current,'稿件或图片已变化，请重新核对本地版本');
    assert(local?.ok === true && local.mode === 'local-drafts' && local.status === 'drafted' &&
      local.revision === revision && local.masterReadback === true &&
      platforms.every(p => local.platforms[p]?.readback === true), '本地审核或回读未通过');
  }
  const feedback = optional('receipts.json');
  const previous = optional('ams-record/result.json');
  const receipts = feedback ? checkReceipts(feedback,post,revision).receipts : {};
  if (previous) {
    assert(previous.mode === 'manual-record' && previous.ok === true && previous.revision === revision &&
      previous.platformChecks, '真实回填的来源、审核或版本不一致');
  }
  const states = {};
  for (const p of platforms) {
    const saved = previous?.platformChecks?.[p];
    const r = receipts[p];
    if (saved) {
      const order = ['draft','pending','published'];
      assert(r && order.indexOf(r.status) >= order.indexOf(saved.status),'请保留已有回执，禁止降级或丢弃');
    }
    if (r) {
      assert.equal(r.account,post.brand,'账号与本批署名不符');
      if (r.status === 'published' && r.visibility === 'private') {
        assert(['私密','仅自己可见','仅我可见'].includes(r.managementLabel) && r.imageCount === 4,
          '私密发布需核实管理页权限和四张图片');
      }
    }
    const reservation = optional(lock(p));
    if (existsSync(file(lock(p)))) {
      assert(reservation?.revision === revision && reservation.platform === p,'预留与当前稿件不符');
      if (r?.status === 'published') assert.equal(r.visibility,reservation.visibility,'实际可见范围与预留不符，停止提交并报告');
    }
    states[p] = ['pending','published'].includes(r?.status) ? r.status : reservation ? 'reserved' : r?.status ?? 'new';
  }
  if (command === 'status') {
    const sim = optional('ams-sim/result.json');
    const simulation = sim?.mode === 'simulation' && sim.ok === true && sim.revision === revision ? sim.status : null;
    return console.log(JSON.stringify({dir,brand:post.brand,defaultVisibility:'private',revision:revision ?? null,
      platforms:states,actualVisibility:Object.fromEntries(platforms.map(p=>[p,receipts[p]?.visibility ?? null])),
      recorded:previous?.status ?? null,simulation},null,2));
  }
  if (command === 'record' || command === 'simulate') {
    if (command === 'record') assert(feedback,'请先回读官方后台并填写 receipts.json');
    return run(process.execPath,['scripts/media-loop-ams.mjs',slug,'--'+command]);
  }

  const p = arg;
  assert(['new','draft'].includes(states[p]),'已预留、待审核或已发布，请只查管理页');
  assert(post.brand !== example.brand && post.topic !== example.topic,'请替换模板选题和示例署名');
  const check = read(file('check-'+p+'.json'));
  const isPublic = flag === '--public';
  const labels = isPublic ? ['公开','公开可见'] : ['仅自己可见','仅我可见'];
  assert(check.revision === revision && check.account === post.brand && check.title === post[p].title,
    '请重新核对版本、账号和标题');
  assert(check.imageCount === 4 && check.imagesMatch === true && check.bodyMatches === true &&
    check.declarationChecked === true, '请核对图文和内容声明');
  assert(labels.includes(check.visibility) && (p === 'douyin' ? check.crossPost === false :
    labels.includes(check.previewVisibility)), '权限、同步或预览与本次发布目标不符');
  const age = Date.now()-Date.parse(check.checkedAt);
  assert(typeof check.checkedAt === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(check.checkedAt) &&
    age >= 0 && age <= 300000,'需在五分钟内重新核对编辑器');
  create(file(lock(p)),{platform:p,revision,visibility:isPublic?'public':'private',reservedAt:new Date().toISOString(),check});
  console.log(p,'已预留一次提交，尚未发帖。再次核对页面，若中断请只查管理页。');
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
