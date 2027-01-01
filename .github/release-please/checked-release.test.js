const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {Manifest} = require('release-please');
const {REQUIRED_CHECKS, requireChecked} = require('./checked-release');
const {main} = require('./run');

const WORKFLOWS = path.join(__dirname, '..', 'workflows');
const MERGED = 'a'.repeat(40);
const HEAD = 'b'.repeat(40);
const candidate = {sha: MERGED, pullRequest: {number: 300}};

let id = 0;
const run = (name, conclusion = 'success', slug = 'github-actions') => ({
  id: ++id, name, conclusion, status: conclusion ? 'completed' : 'in_progress', app: {slug},
});
const all = (...extra) => [...REQUIRED_CHECKS.map(name => run(name)), ...extra];
const without = name => all().filter(check => check.name !== name);

function fake({head = all(), merged = [], sameTree = true} = {}) {
  const checks = {[HEAD]: head, [MERGED]: merged};
  const octokit = {
    checks: {listForRef: async ({ref, filter}) => {
      assert.equal(filter, 'all');
      return checks[ref];
    }},
    git: {getCommit: async ({commit_sha: sha}) => ({data: {tree: {sha: sameTree || sha === HEAD ? 'tree' : 'other'}}})},
    pulls: {get: async ({pull_number: number}) => {
      assert.equal(number, 300);
      return {data: {head: {sha: HEAD}}};
    }},
    paginate: (call, options) => call(options),
  };
  return {
    repository: {owner: 'o', repo: 'r', defaultBranch: 'main'},
    getGitHubApi: () => ({octokit}),
    async getFileJson(name) {
      return name === 'release-please-config.json'
        ? JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', name), 'utf8')) : {'.': '0.25.0'};
    },
  };
}

test('リリースPRのheadの検査が全部合格し、中身が同じなら進む', async () => {
  assert.match(await requireChecked(fake(), candidate), /#300 のhead bbbbbbb/);
  await requireChecked(fake({head: all(run('Verify screenshots', 'skipped'), run('other', 'neutral'))}), candidate);
});

test('要る検査が、無い、失敗、途中、取り消し、飛ばされた、のどれかなら止まる', async () => {
  for (const name of REQUIRED_CHECKS) {
    await assert.rejects(requireChecked(fake({head: without(name)}), candidate),
      error => error.message.includes(`- ${name}: 結果が無い`));
    for (const conclusion of ['failure', null, 'cancelled', 'skipped', 'timed_out']) {
      await assert.rejects(requireChecked(fake({head: [...without(name), run(name, conclusion)]}), candidate),
        error => error.message.includes(`- ${name}: ${conclusion ?? 'in_progress'}`));
    }
  }
});

test('要る検査のほかにも、失敗したか途中の検査がheadにあれば止まる', async () => {
  for (const conclusion of ['failure', null]) {
    await assert.rejects(requireChecked(fake({head: all(run('PR title', conclusion))}), candidate), /- PR title: /);
  }
});

test('流し直した検査は、並びによらず、いちばん新しい結果で決める', async () => {
  const old = run('Run tests', 'failure');
  const passed = all();
  for (const head of [[old, ...passed], [...passed, old]]) await requireChecked(fake({head}), candidate);
  const failed = run('Run tests', 'failure');
  for (const head of [[failed, ...passed], [...passed, failed]]) {
    await assert.rejects(requireChecked(fake({head}), candidate), /Run tests: failure/);
  }
});

test('ほかのアプリが同じ名前で登録した結果は、証拠にしない', async () => {
  const head = [...without('Run tests'), run('Run tests', 'success', 'other-app')];
  await assert.rejects(requireChecked(fake({head}), candidate), /Run tests: 結果が無い/);
});

test('中身が違えば、headの検査が合格していても止まる', async () => {
  await assert.rejects(requireChecked(fake({sameTree: false}), candidate), /中身が違う/);
});

test('中身が違っても、リリースするコミット自身の検査が合格していれば進む', async () => {
  const merged = all(run('release-please', null), run('build-mac-dmg', 'failure'));
  assert.match(await requireChecked(fake({sameTree: false, merged}), candidate), /aaaaaaa 自身の検査/);
});

test('確かめられなければ、リリースもリリースPRも作らない', async t => {
  const calls = [];
  t.mock.method(console, 'log', () => {});
  t.mock.method(Manifest.prototype, 'buildReleases', async () => [candidate]);
  t.mock.method(Manifest.prototype, 'createReleases', async () => { calls.push('createReleases'); return []; });
  t.mock.method(Manifest.prototype, 'createPullRequests', async () => { calls.push('createPullRequests'); return []; });
  await assert.rejects(main({env: {}, github: fake({head: []})}), /リリースしない/);
  assert.deepEqual(calls, []);
});

test('確かめた後に増えた候補は、その回ではリリースしない', async t => {
  let built = 0;
  let released;
  t.mock.method(console, 'log', () => {});
  t.mock.method(Manifest.prototype, 'buildReleases', async () => (built++ === 0 ? [candidate] : [candidate, {sha: 'new'}]));
  t.mock.method(Manifest.prototype, 'createReleases', async function () {
    released = await this.buildReleases();
    return [];
  });
  t.mock.method(Manifest.prototype, 'createPullRequests', async () => []);
  await main({env: {}, github: fake()});
  assert.deepEqual(released, [candidate]);
});

test('要る検査の名前は、PRで流れ、mainのコミットにも流せるワークフローのジョブの名前にある', () => {
  const workflows = fs.readdirSync(WORKFLOWS).map(file => fs.readFileSync(path.join(WORKFLOWS, file), 'utf8'));
  for (const name of REQUIRED_CHECKS) {
    const text = workflows.find(workflow => workflow.includes(`\n    name: ${name}\n`) || workflow.includes(`\n  ${name}:\n`));
    assert.ok(text, name);
    assert.match(text, /^  pull_request:/m, name);
    // gitleaksは、mainへのpushで、リリースするコミット自身にも流れる
    assert.match(text, name === 'Secret scan (gitleaks)' ? /^  push:/m : /^  workflow_dispatch:/m, name);
  }
});
