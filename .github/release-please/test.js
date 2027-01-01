const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Manifest} = require('release-please');
const {MergedPullRequests} = require('./merged-pull-requests');
const {loadManifest, main} = require('./run');

const ROOT = path.join(__dirname, '..', '..');
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'release-please-config.json'), 'utf8'));

// GitHubにあるmainとPRの代わり。mergeとsquashとpushを、起きた順に呼んで履歴を作る。
// 時刻は1回の操作ごとに1分進む。書き込みの関数は持たせない
class FakeRepository {
  constructor() {
    this.minute = 0;
    this.number = 0;
    this.commits = [];
    this.pulls = [];
    this.warnings = [];
    this.infos = [];
    this.pageSize = 100;
    this.push('chore: 始まり');
    this.release = this.merge('chore(main): release 0.25.0', [], {head: 'release-please--branches--main'});
  }

  tick() { return new Date(Date.UTC(2026, 10, 1, 0, this.minute++)).toISOString(); }

  commit(message, parents) {
    const sha = `${this.commits.length.toString(16).padStart(7, '0')}${'0'.repeat(33)}`;
    this.commits.unshift({sha, message, parents: parents.filter(Boolean).map(parent => ({sha: parent}))});
    return sha;
  }

  pull(title, sha, {body = null, base = 'main', head = 'topic'} = {}) {
    const at = this.tick();
    const pr = {
      number: ++this.number, title, body, merged_at: at, updated_at: at, merge_commit_sha: sha,
      base: {ref: base}, head: {ref: head},
    };
    this.pulls.push(pr);
    return pr;
  }

  push(message) { this.head = this.commit(message, [this.head]); }

  merge(title, messages = [], options = {}) {
    let tip = this.head;
    for (const message of messages) tip = this.commit(message, [tip]);
    const sha = this.commit(options.message ?? title, [this.head, messages.length ? tip : this.commit(title, [this.head])]);
    this.head = sha;
    return this.pull(title, sha, options);
  }

  squash(title) {
    this.push(title);
    return this.pull(title, this.head);
  }

  // release-pleaseが使うGitHubの口
  api({config = CONFIG} = {}) {
    const repo = this;
    const files = {'release-please-config.json': config, '.release-please-manifest.json': {'.': '0.25.0'}};
    const releasePr = {
      number: repo.release.number, title: repo.release.title, body: '', baseBranchName: 'main',
      headBranchName: 'release-please--branches--main', mergeCommitOid: repo.release.merge_commit_sha,
      labels: [], files: [],
    };
    async function* pages(list) {
      for (let i = 0; i < list.length; i += repo.pageSize) yield {data: list.slice(i, i + repo.pageSize)};
    }
    const listCommits = () => pages(repo.commits);
    // 引数の既定は、GitHubのAPIと同じ。sortを渡すと古い順、渡さないと作った順の新しい側からになる
    const list = async function* ({base, state = 'open', sort, direction = sort ? 'asc' : 'desc'}) {
      const key = pr => (sort === 'updated' ? pr.updated_at : String(pr.number).padStart(6, '0'));
      for (let page = 0; page === 0 || page * repo.pageSize < repo.pulls.length; page++) {
        // ページごとに、その時点の並びから切り出す
        const sorted = repo.pulls
          .filter(pr => pr.base.ref === base && (state === 'all' || (pr.state ?? 'closed') === state))
          .sort((a, b) => (key(a) < key(b) ? 1 : -1) * (direction === 'desc' ? 1 : -1));
        yield {data: sorted.slice(page * repo.pageSize, (page + 1) * repo.pageSize)};
        repo.afterPage?.(page);
      }
    };
    const octokit = {repos: {listCommits}, pulls: {list}, paginate: {iterator: (call, options) => call(options)}};
    return {
      repository: {owner: 'o', repo: 'r', defaultBranch: 'main'},
      getGitHubApi: () => ({octokit}),
      octokit,
      async getFileJson(name) { return files[name]; },
      // コミットとPRの結び付きは、リリースのほかは空で返す。プラグインは頼ってはいけない
      async *mergeCommitIterator() {
        for (const {sha, message} of repo.commits) {
          yield {sha, message, files: [], pullRequest: sha === repo.release.merge_commit_sha ? releasePr : undefined};
        }
      },
      async *releaseIterator() {
        if (repo.noRelease) return;
        yield {id: 1, name: 'v0.25.0', tagName: 'v0.25.0', sha: repo.release.merge_commit_sha, notes: '', url: ''};
      },
      async *tagIterator() {},
      async *pullRequestIterator() {},
    };
  }

  // 次のリリースPRの版と、CHANGELOGの項目を返す。リリースPRを作らないならnull
  async next(github = this.api()) {
    const manifest = await loadManifest(github);
    const log = list => message => list.push(message);
    for (const plugin of manifest.plugins) {
      plugin.logger = {...console, warn: log(this.warnings), info: log(this.infos), debug() {}};
    }
    const [pr] = await manifest.buildPullRequests([], []);
    if (!pr) return null;
    const entries = pr.body.toString().split('\n').filter(line => line.startsWith('* '))
      .map(line => line.slice(2).replace(/\]\([^)]*\)/g, ']').replace(/ \(\[[0-9a-f]{7}\]\)$/, ''));
    return {version: pr.version.toString(), entries};
  }
}

test('fixのPRは、途中のコミットにfixとfeatがあっても、patchで1件だけ載る', async () => {
  const repo = new FakeRepository();
  repo.merge('fix(core): 削除を拒否する', [
    'feat(core): 関数を足す', 'fix(core): 1つ目の直しの抜けを直す', 'fix(core): 削除を拒否する', 'メモ',
  ]);
  assert.deepEqual(await repo.next(), {version: '0.25.1', entries: ['**core:** 削除を拒否する ([#2])']});
});

test('マージしたPRが全部、種類ごとに1件ずつ、番号つきで載る', async () => {
  const repo = new FakeRepository();
  repo.merge('fix(core): 1つ目', ['fix: a']);
  repo.merge('feat(cli): 2つ目', ['feat: b', 'feat: c']);
  repo.merge('docs: 載らない', ['fix: d']);
  repo.squash('fix(desktop): 4つ目 (#5)');
  repo.merge('perf(core): 5つ目');
  repo.merge('revert: 6つ目');
  assert.deepEqual(await repo.next(), {version: '0.26.0', entries: [
    '**cli:** 2つ目 ([#3])', '**core:** 1つ目 ([#2])', '**desktop:** 4つ目 ([#5])', '**core:** 5つ目 ([#6])', '6つ目 ([#7])',
  ]});
  assert.equal(repo.infos.length, 6);
});

test('!の付いたPRはmajorに上がる。途中の破壊的変更の印では上がらない', async () => {
  const breaking = new FakeRepository();
  breaking.merge('feat(core)!: 形式を変える');
  breaking.merge('fix: 直す');
  assert.equal((await breaking.next()).version, '1.0.0');
  const inner = new FakeRepository();
  inner.merge('fix(core): 直す', ['refactor(core)!: 名前を変える', 'feat: 足す\n\nBREAKING CHANGE: 引数']);
  assert.equal((await inner.next()).version, '0.25.1');
});

test('docsのPRだけなら、途中にfixがあっても、リリースPRを作らない', async () => {
  const repo = new FakeRepository();
  repo.merge('docs: 説明を直す', ['fix: 誤字を直す']);
  assert.equal(await repo.next(), null);
});

test('マージコミットのメッセージと説明文の行は読まない', async () => {
  const repo = new FakeRepository();
  repo.merge('fix(core): 直す', [], {
    message: 'Merge pull request #2 from o/topic\n\nfeat(core): 別の題',
    body: '説明\n\nfeat(cli): 別の変更\n\nBREAKING CHANGE: 無い',
  });
  assert.deepEqual(await repo.next(), {version: '0.25.1', entries: ['**core:** 直す ([#2])']});
});

test('説明文のBEGIN_COMMIT_OVERRIDEは、コミットの数によらず1回だけ効く', async () => {
  const repo = new FakeRepository();
  repo.merge('fix(core): 直す', ['fix: a', 'fix: b'], {
    body: 'BEGIN_COMMIT_OVERRIDE\nfix(core): 直す\n\nfeat(cli): 足す\nEND_COMMIT_OVERRIDE',
  });
  assert.deepEqual(await repo.next(), {version: '0.26.0', entries: ['**cli:** 足す', '**core:** 直す']});
  assert.match(repo.infos[0], /#2 \(説明文の上書き\)/);
});

test('BEGIN_COMMIT_OVERRIDEは、行の全体がその語で、ENDもあるときだけ効く', async () => {
  for (const body of [
    '`BEGIN_COMMIT_OVERRIDE` と `END_COMMIT_OVERRIDE` の間の行を読む仕組みを直す',
    'BEGIN_COMMIT_OVERRIDE\nfeat(core)!: ENDが無い',
    '依存の更新の説明: BEGIN_COMMIT_OVERRIDE\nfeat!: 別のリポジトリの変更\nEND_COMMIT_OVERRIDE',
  ]) {
    const repo = new FakeRepository();
    repo.merge('fix(core): 直す', [], {body});
    assert.deepEqual(await repo.next(), {version: '0.25.1', entries: ['**core:** 直す ([#2])']}, body);
  }
});

test('ほかのPRがコミットごと引き継いだPRも、1件として載る', async () => {
  const repo = new FakeRepository();
  repo.merge('fix: 引き継いで直す', ['feat(core): 元のPRの機能', 'fix: 直す']);
  // GitHubは、元のPRのheadがmainに入ると、そのheadをマージのコミットとして、マージ済みにする
  repo.pull('feat(core): 元のPRの機能', repo.commits.find(commit => commit.message.startsWith('feat')).sha);
  assert.deepEqual(await repo.next(), {version: '0.26.0', entries: ['**core:** 元のPRの機能 ([#3])', '引き継いで直す ([#2])']});
});

test('ほかのブランチへマージしたPRと、前のリリースより前のPRは読まない', async () => {
  const repo = new FakeRepository();
  repo.pull('feat(core): 積み上げたPR', 'f'.repeat(40), {base: 'topic'});
  repo.merge('fix(core): 直す');
  repo.pulls.push({...repo.release, number: 99, title: 'feat: 前のリリースに入った機能', merge_commit_sha: 'e'.repeat(40),
    merged_at: '2026-10-01T00:00:00Z', updated_at: '2026-12-31T00:00:00Z'});
  repo.pulls.push({...repo.release, number: 98, title: 'feat: マージせずに閉じた', merge_commit_sha: 'd'.repeat(40),
    merged_at: null, updated_at: '2026-12-31T00:00:00Z'});
  assert.deepEqual(await repo.next(), {version: '0.25.1', entries: ['**core:** 直す ([#3])']});
});

test('前のリリースと同じ秒にマージしたPRも、mainの上で後にあれば読む', async () => {
  const repo = new FakeRepository();
  const pr = repo.merge('fix(core): 直す');
  pr.merged_at = repo.release.merged_at;
  assert.deepEqual(await repo.next(), {version: '0.25.1', entries: ['**core:** 直す ([#2])']});
});

test('コミットとPRの一覧が何ページあっても、全部読む', async () => {
  const repo = new FakeRepository();
  repo.pageSize = 2;
  for (let i = 1; i <= 7; i++) repo.merge(i === 1 ? 'feat: いちばん古い機能' : `fix: 直し${i}`, ['a', 'b']);
  const {version, entries} = await repo.next();
  assert.equal(version, '0.26.0');
  assert.equal(entries.length, 7);
});

test('前のリリースのPRに後からコメントが付いても、その後のPRを全部読む', async () => {
  const repo = new FakeRepository();
  repo.pageSize = 2;
  for (let i = 1; i <= 5; i++) repo.merge(i === 1 ? 'feat: いちばん古い機能' : `fix: 直し${i}`);
  repo.release.updated_at = repo.tick();
  const {version, entries} = await repo.next();
  assert.equal(version, '0.26.0');
  assert.equal(entries.length, 5);
});

test('一覧を読む間に更新されたPRも、落とさず、二重にも載せない', async () => {
  // リリースのPRを含めて、ちょうど2ページになる数と、3ページになる数で試す
  for (const count of [3, 5]) {
    const repo = new FakeRepository();
    repo.pageSize = 2;
    const oldest = repo.merge('feat: いちばん古い機能');
    for (let i = 2; i <= count; i++) repo.merge(`fix: 直し${i}`);
    let done = false;
    repo.afterPage = () => {
      if (!done) oldest.updated_at = repo.tick();
      done = true;
    };
    const {version, entries} = await repo.next();
    assert.equal(version, '0.26.0');
    assert.equal(entries.length, count);
  }
});

test('一覧が読むたびに変わり続けたら止まる', async () => {
  const repo = new FakeRepository();
  repo.pageSize = 2;
  const prs = [1, 2, 3, 4].map(i => repo.merge(`fix: 直し${i}`));
  repo.afterPage = () => { prs[0].updated_at = repo.tick(); };
  await assert.rejects(repo.next(), /読む間に変わり続けた/);
});

test('マージコミットのPRが一覧に無ければ、版を決めずに止まる', async () => {
  const repo = new FakeRepository();
  repo.merge('fix(core): 直す');
  const lost = repo.merge('feat(core): 一覧に無い');
  repo.pulls = repo.pulls.filter(pr => pr !== lost);
  await assert.rejects(repo.next(), new RegExp(`マージコミット ${lost.merge_commit_sha.slice(0, 7)} のPRが一覧に無い`));
});

test('PRを通さないpushは、警告に出して読まない', async () => {
  const repo = new FakeRepository();
  repo.merge('fix(core): 直す');
  repo.push('feat: 直接のpush');
  assert.deepEqual(await repo.next(), {version: '0.25.1', entries: ['**core:** 直す ([#2])']});
  assert.equal(repo.warnings.length, 1);
  assert.match(repo.warnings[0], /PRを通さずに入ったコミット/);
});

test('読めないタイトルは、全部の番号を出して止まる', async () => {
  const repo = new FakeRepository();
  repo.merge('不具合を直した');
  repo.merge('Revert "feat(core): 足す"');
  repo.merge('Fix: 大文字の型');
  repo.merge('feat(core): 足す', [], {body: 'BEGIN_COMMIT_OVERRIDE\n画面を足した\nEND_COMMIT_OVERRIDE'});
  await assert.rejects(repo.next(), error => {
    for (const number of [2, 3, 4, 5]) assert.match(error.message, new RegExp(`#${number} `));
    return true;
  });
});

test('取りやめたリリースの変更は、次のリリースPRに載る', async () => {
  const repo = new FakeRepository();
  repo.merge('fix(core): 直す');
  repo.merge('chore(main): release 0.25.1', [], {head: 'release-please--branches--main'});
  repo.merge('chore(release): 0.25.1を取りやめる');
  repo.merge('fix(core): 検査に落ちた所を直す');
  const {version, entries} = await repo.next();
  assert.equal(version, '0.25.1');
  assert.equal(entries.length, 2);
});

test('前のリリースやそのPRが見つからなければ止まる', async () => {
  const noRelease = new FakeRepository();
  noRelease.merge('fix: 直す');
  noRelease.noRelease = true;
  await assert.rejects(noRelease.next(), /前のリリースが見つからない/);
  const noPr = new FakeRepository();
  noPr.merge('fix: 直す');
  noPr.pulls.shift();
  await assert.rejects(noPr.next(), /のPRが見つからない/);
  const cut = new FakeRepository();
  cut.merge('fix: 直す');
  cut.merge('fix: もう1つ直す');
  cut.commits = cut.commits.slice(0, 1);
  await assert.rejects(cut.next(), /に届かない/);
});

test('一覧を読むAPIが失敗したら止まる', async () => {
  for (const [group, name] of [['repos', 'listCommits'], ['pulls', 'list']]) {
    const repo = new FakeRepository();
    repo.merge('fix: 直す');
    const github = repo.api();
    github.octokit[group][name] = async function* () { throw new Error('502'); };
    await assert.rejects(repo.next(github), /502/);
  }
});

test('プラグインは、パッケージが2つ以上の設定を断る', async () => {
  const plugin = new MergedPullRequests({}, 'main', {}, console);
  await assert.rejects(plugin.preconfigure({}, {a: [], b: []}, {}), /パッケージが1つ/);
});

test('設定は、プラグインを指定し、版の上げ方と下書きの既定を変えていない', () => {
  assert.deepEqual(Object.keys(CONFIG).sort(), ['packages', 'plugins']);
  assert.deepEqual(CONFIG.plugins, ['merged-pull-requests']);
  assert.deepEqual(Object.keys(CONFIG.packages['.']).sort(), ['extra-files', 'release-type']);
});

test('設定からプラグインが外れたら止まる', async () => {
  const config = {packages: CONFIG.packages};
  await assert.rejects(loadManifest(new FakeRepository().api({config})), /pluginsにmerged-pull-requestsが無い/);
});

// main()を、リリースとPRを作る関数だけを差し替えて動かす
async function runMain(t, {createReleases, createPullRequests}) {
  const output = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'release-please-')), 'output');
  fs.writeFileSync(output, '');
  const calls = [];
  const manifests = new Set();
  const record = (name, result) => async function () {
    calls.push(name);
    manifests.add(this);
    return result();
  };
  t.mock.method(console, 'log', () => {});
  t.mock.method(Manifest.prototype, 'createReleases', record('createReleases', createReleases));
  t.mock.method(Manifest.prototype, 'createPullRequests', record('createPullRequests', createPullRequests));
  let error = null;
  try {
    await main({env: {GITHUB_OUTPUT: output}, github: new FakeRepository().api()});
  } catch (caught) {
    error = caught;
  }
  return {error, calls, manifests: manifests.size, output: fs.readFileSync(output, 'utf8')};
}

test('リリースが無い回は、リリースPRだけを作り、後のジョブへ何も渡さない', async t => {
  const result = await runMain(t, {createReleases: () => [undefined], createPullRequests: () => [{number: 9, title: 't'}]});
  assert.deepEqual(result, {error: null, calls: ['createReleases', 'createPullRequests'], manifests: 2, output: ''});
});

test('リリースを作ったら、後のジョブへ渡し、状態を読み直してからリリースPRを作る', async t => {
  const result = await runMain(t, {createReleases: () => [{tagName: 'v0.25.1'}], createPullRequests: () => [undefined]});
  assert.deepEqual(result, {
    error: null, calls: ['createReleases', 'createPullRequests'], manifests: 2,
    output: 'release_created=true\ntag_name=v0.25.1\n',
  });
});

test('リリースの作成に失敗したら、リリースPRを作らずに失敗する', async t => {
  const result = await runMain(t, {createReleases: () => { throw new Error('502'); }, createPullRequests: () => []});
  assert.match(result.error.message, /502/);
  assert.deepEqual(result.calls, ['createReleases']);
  assert.equal(result.output, '');
});

test('リリースPRの作成に失敗したら失敗する。作ったリリースの出力は残る', async t => {
  const result = await runMain(t, {
    createReleases: () => [{tagName: 'v0.25.1'}], createPullRequests: () => { throw new Error('403'); },
  });
  assert.match(result.error.message, /403/);
  assert.equal(result.output, 'release_created=true\ntag_name=v0.25.1\n');
});

test('コマンドとして動かして失敗したら、終了コードが1になる', () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'run.js')], {
    env: {PATH: process.env.PATH, GITHUB_REPOSITORY: 'o/r'}, encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /RELEASE_PLEASE_TOKENが無い/);
});

test('コマンドとして動かすと、最初の行で、ログの行を命令として読むのを止める', () => {
  const first = () => spawnSync(process.execPath, [path.join(__dirname, 'run.js')], {
    env: {PATH: process.env.PATH, GITHUB_REPOSITORY: 'o/r'}, encoding: 'utf8',
  }).stdout.split('\n')[0];
  const line = first();
  assert.match(line, /^::stop-commands::[0-9a-f-]{36}$/);
  // 決まった値だと、タイトルに書いて戻せる
  assert.notEqual(line, first());
});
