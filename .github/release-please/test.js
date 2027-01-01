const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Manifest} = require('release-please');
const {MergedPullRequests} = require('./merged-pull-requests');
const {loadManifest, main} = require('./run');

const ROOT = path.join(__dirname, '..', '..');
const RELEASE_SHA = 'release';
const quiet = {error() {}, warn() {}, info() {}, debug() {}, trace() {}};

let sequence = 0;
function commit(message, pullRequest) {
  const sha = `sha${++sequence}`;
  return {sha, message, files: ['crates/core/src/lib.rs'], pullRequest};
}

// 途中のコミットと、それをmainへ入れたマージコミットを、GitHubが返す新しい順で作る
let number = 0;
function merged(title, messages = [], {body = '', base = 'main', mergeMessage} = {}) {
  const pr = {
    number: ++number, title, body, baseBranchName: base, headBranchName: 'topic', labels: [], files: [],
  };
  const merge = commit(mergeMessage ?? `${title}\n\n${body}`, pr);
  pr.mergeCommitOid = merge.sha;
  return [merge, ...messages.map(message => commit(message, pr))];
}

// GitHubの代わり。このリポジトリの設定のファイルを読ませ、書き込みの関数は持たせない
function fakeGitHub(commits, {config} = {}) {
  const releasePr = {
    number: 1, title: 'chore(main): release 0.25.0', body: '', baseBranchName: 'main',
    headBranchName: 'release-please--branches--main', mergeCommitOid: RELEASE_SHA, labels: [], files: [],
  };
  const history = [...commits, {sha: RELEASE_SHA, message: releasePr.title, files: [], pullRequest: releasePr}];
  const files = {
    'release-please-config.json': config ??
      JSON.parse(fs.readFileSync(path.join(ROOT, 'release-please-config.json'), 'utf8')),
    '.release-please-manifest.json': {'.': '0.25.0'},
  };
  return {
    repository: {owner: 'o', repo: 'r', defaultBranch: 'main'},
    async getFileJson(name) { return files[name]; },
    async *mergeCommitIterator() { yield* history; },
    async *releaseIterator() {
      yield {id: 1, name: 'v0.25.0', tagName: 'v0.25.0', sha: RELEASE_SHA, notes: '', url: ''};
    },
    async *tagIterator() { yield {name: 'v0.25.0', sha: RELEASE_SHA}; },
    async *pullRequestIterator() {},
  };
}

async function releaseFor(commits, options) {
  const manifest = await loadManifest(fakeGitHub(commits, options));
  for (const plugin of manifest.plugins) plugin.logger = quiet;
  const [pr] = await manifest.buildPullRequests([], []);
  if (!pr) return null;
  const entries = pr.body.toString().split('\n').filter(line => line.startsWith('* '))
    .map(line => line.slice(2).replace(/ \(\[.*$/, ''));
  return {version: pr.version.toString(), entries};
}

test('fixのPRは、途中のコミットにfixとfeatがあっても、patchで1件だけ載る', async () => {
  const commits = merged('fix(core): 削除を拒否する', [
    'fix(core): 1つ目の直しの抜けを直す', 'feat(core): 関数を足す', 'fix(core): 削除を拒否する', 'メモ',
    "Merge remote-tracking branch 'origin/main' into fix/x",
  ]);
  assert.deepEqual(await releaseFor(commits), {version: '0.25.1', entries: ['**core:** 削除を拒否する']});
});

test('featのPRはminorに、!の付いたPRはmajorに上がる', async () => {
  assert.equal((await releaseFor([...merged('feat(core): 足す'), ...merged('fix: 直す')])).version, '0.26.0');
  assert.equal((await releaseFor(merged('feat(core)!: 形式を変える'))).version, '1.0.0');
});

test('途中の破壊的変更の印では、版が上がらない', async () => {
  const commits = merged('fix(core): 直す', ['refactor(core)!: 名前を変える', 'feat: 足す\n\nBREAKING CHANGE: 引数']);
  assert.equal((await releaseFor(commits)).version, '0.25.1');
});

test('docsのPRだけなら、途中にfixがあっても、リリースPRを作らない', async () => {
  assert.equal(await releaseFor(merged('docs: 説明を直す', ['fix: 誤字を直す'])), null);
});

test('マージコミットのメッセージを解釈できなくても、PRのタイトルで載る', async () => {
  for (const mergeMessage of [
    'fix(core): 直す\n\n判定(既定(共有))を直す', 'Merge pull request #1 from o/topic\n\nfix(core): 直す', '',
  ]) {
    assert.deepEqual(await releaseFor(merged('fix(core): 直す', [], {mergeMessage})),
      {version: '0.25.1', entries: ['**core:** 直す']});
  }
});

test('説明文の行は、別の変更としても破壊的変更としても読まない', async () => {
  const commits = merged('fix(core): 直す', [], {body: '説明\n\nfeat(cli): 別の変更\n\nBREAKING CHANGE: 無い'});
  assert.deepEqual(await releaseFor(commits), {version: '0.25.1', entries: ['**core:** 直す']});
});

test('説明文のBEGIN_COMMIT_OVERRIDEは、コミットの数によらず1回だけ効く', async () => {
  const body = 'BEGIN_COMMIT_OVERRIDE\nfix(core): 直す\n\nfeat(cli): 足す\nEND_COMMIT_OVERRIDE';
  const result = await releaseFor(merged('fix(core): 直す', ['fix: a', 'fix: b'], {body}));
  assert.equal(result.version, '0.26.0');
  assert.deepEqual(result.entries.sort(), ['**cli:** 足す', '**core:** 直す']);
});

test('ほかのブランチへマージしたPRは読まない', async () => {
  const inner = merged('feat(core): 積み上げたPR', ['feat: a'], {base: 'topic'});
  assert.deepEqual(await releaseFor([...merged('fix(core): 直す'), ...inner]),
    {version: '0.25.1', entries: ['**core:** 直す']});
});

test('squashで入ったPRと、PRに結び付かないコミットが混ざっていてもよい', async () => {
  const squashed = merged('fix(core): 直す (#77)');
  assert.deepEqual(await releaseFor([commit('feat: 直接のpush'), ...squashed]),
    {version: '0.25.1', entries: ['**core:** 直す']});
});

test('設定からプラグインが外れたら止まる', async () => {
  const config = {packages: {'.': {'release-type': 'simple'}}};
  await assert.rejects(loadManifest(fakeGitHub([], {config})), /pluginsにmerged-pull-requestsが無い/);
});

test('トークンが無ければ止まる', async () => {
  await assert.rejects(main({env: {GITHUB_REPOSITORY: 'o/r'}}), /RELEASE_PLEASE_TOKEN/);
});

test('リリースを作ったときだけ、後のジョブへrelease_createdとtag_nameを渡す', async t => {
  const output = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'release-please-')), 'output');
  fs.writeFileSync(output, '');
  const env = {GITHUB_OUTPUT: output};
  t.mock.method(console, 'log', () => {});
  t.mock.method(Manifest.prototype, 'createPullRequests', async () => [undefined]);
  const create = t.mock.method(Manifest.prototype, 'createReleases', async () => []);
  await main({env, github: fakeGitHub([])});
  assert.equal(fs.readFileSync(output, 'utf8'), '');
  create.mock.mockImplementation(async () => [{tagName: 'v0.25.1'}]);
  await main({env, github: fakeGitHub([])});
  assert.equal(fs.readFileSync(output, 'utf8'), 'release_created=true\ntag_name=v0.25.1\n');
});

test('プラグインは、パッケージが2つ以上の設定を断る', async () => {
  const plugin = new MergedPullRequests({}, 'main', {}, quiet);
  await assert.rejects(plugin.preconfigure({}, {a: [], b: []}), /パッケージが1つ/);
});
