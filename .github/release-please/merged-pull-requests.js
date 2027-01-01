// release-pleaseに、mainへマージしたPRだけを読ませるプラグイン。
//
// PRはマージコミットでマージするので、途中のコミットも全部mainに残る。標準の
// release-pleaseは途中のコミットも1件ずつ読み、同じ変更をCHANGELOGに何度も載せ、
// 途中のfeatや破壊的変更の印で版を上げる。途中のコミットの書き方を縛る代わりに、
// 版とCHANGELOGの入力を、PR1つにつきタイトル1つにする。
//
// PRは、コミットとPRの結び付きからではなく、マージ済みのPRの一覧から読む。ほかのPRが
// コミットごと引き継いだPRは、結び付きが引き継いだ側にだけ付き、そこからは読めない。
// 結び付きが空で返ったPRも同じである。読めていないPRがあるときは、版を決めずに止まる。
const {ManifestPlugin} = require('release-please/build/src/plugin');
const {parseConventionalCommits} = require('release-please/build/src/commit');

const PLUGIN_NAME = 'merged-pull-requests';
// core_commit_standardの型の一覧と同じ。ほかの型は、CHANGELOGに載らずに消える
const TYPES = [
  'feat', 'fix', 'perf', 'revert', 'docs', 'style', 'refactor', 'test', 'build', 'ci', 'chore',
];

// 説明文のBEGIN_COMMIT_OVERRIDEの行とEND_COMMIT_OVERRIDEの行の間を返す。release-pleaseは、行の途中に
// この語があるだけでも、ENDが無くても読む。この語を説明しただけの文で版が変わらないように、行の全体が
// この語で、両方がそろったときだけ使う
function overrideBlock(body) {
  const lines = (body ?? '').split(/\r?\n/).map(line => line.trim());
  const begin = lines.indexOf('BEGIN_COMMIT_OVERRIDE');
  const end = lines.indexOf('END_COMMIT_OVERRIDE', begin + 1);
  return begin === -1 || end === -1 ? null : lines.slice(begin, end + 1).join('\n');
}

// PRのタイトルか、説明文の上書きの中を、CHANGELOGの項目として読む。読めないときは、理由をproblemに入れる
function readPullRequest({number, title, body, sha = ''}) {
  const suffix = `(#${number})`;
  const override = overrideBlock(body);
  const unread = [];
  const logger = {
    error() {}, warn() {}, info() {}, trace() {},
    debug(message) { if (message.startsWith('commit could not be parsed')) unread.push(message); },
  };
  const entries = parseConventionalCommits([{
    sha,
    message: title.includes(suffix) ? title : `${title} ${suffix}`,
    files: [],
    pullRequest: {number, title, body: override ?? '', labels: [], files: []},
  }], logger);
  const unknown = entries.filter(entry => !TYPES.includes(entry.type)).map(entry => entry.type);
  let problem = null;
  const empty = entries.some(entry => entry.bareMessage.replace(suffix, '').trim() === '');
  if (entries.length === 0 || unread.length > 0 || empty) problem = '「型(scope): 要約」の形で読めない';
  else if (unknown.length > 0) problem = `型の一覧に無い型を使っている: ${unknown.join(', ')}`;
  return {entries, problem, overridden: override !== null};
}

// branchの先頭から、最初の親だけをたどって、untilの手前までのコミットを返す
async function firstParentCommits(octokit, repository, branch, until) {
  const parents = new Map();
  const chain = [];
  let next;
  const pages = octokit.paginate.iterator(octokit.repos.listCommits, {...repository, sha: branch, per_page: 100});
  for await (const {data} of pages) {
    for (const commit of data) {
      next ??= commit.sha;
      parents.set(commit.sha, commit.parents.map(parent => parent.sha));
    }
    while (next !== until && parents.has(next)) {
      chain.push({sha: next, parents: parents.get(next)});
      next = parents.get(next)[0];
    }
    if (next === until) return chain;
  }
  throw new Error(`${PLUGIN_NAME}: ${branch}の先頭から前のリリース ${until.slice(0, 7)} に届かない`);
}

// 前のリリースのPRと、その後にマージしたPRを返す。更新の新しい順に読み、前のリリースより
// 前に更新が止まったPRまで来たら終える。マージは更新なので、後からマージしたPRは必ず先に出る
async function mergedSince(octokit, repository, branch, releaseSha) {
  const options = {
    ...repository, base: branch, state: 'closed', sort: 'updated', direction: 'desc', per_page: 100,
  };
  const state = list => JSON.stringify(list.map(pr => [pr.number, pr.updated_at]));
  for (let attempt = 0; attempt < 5; attempt++) {
    const merged = new Map();
    let release;
    let first;
    let count = 0;
    for await (const {data} of octokit.paginate.iterator(octokit.pulls.list, options)) {
      first ??= state(data);
      count++;
      for (const pr of data) {
        if (!pr.merged_at) continue;
        merged.set(pr.number, pr);
        if (pr.merge_commit_sha === releaseSha) release = pr;
      }
      const last = data.at(-1);
      if (release && last && last.updated_at < release.merged_at) break;
    }
    // 読む間に更新されたPRは1ページ目へ移り、後のページでは見つからない。1ページ目が変わっていたら読み直す
    if (count > 1) {
      const again = await octokit.paginate.iterator(octokit.pulls.list, options)[Symbol.asyncIterator]().next();
      if (state(again.value.data) !== first) continue;
    }
    if (!release) throw new Error(`${PLUGIN_NAME}: 前のリリース ${releaseSha.slice(0, 7)} のPRが見つからない`);
    return {release, merged: [...merged.values()]};
  }
  throw new Error(`${PLUGIN_NAME}: PRの一覧が、読む間に変わり続けた`);
}

class MergedPullRequests extends ManifestPlugin {
  async preconfigure(strategiesByPath, commitsByPath, releasesByPath) {
    const paths = Object.keys(commitsByPath);
    if (paths.length !== 1) {
      // processCommitsはどのパッケージのコミットかを受け取らないので、分けて扱えない
      throw new Error(`${PLUGIN_NAME}: パッケージが1つの設定だけを扱える: ${paths.join(', ')}`);
    }
    const releaseSha = releasesByPath[paths[0]]?.sha;
    if (!releaseSha) throw new Error(`${PLUGIN_NAME}: 前のリリースが見つからない`);
    this.entries = await this.readMergedPullRequests(releaseSha);
    return strategiesByPath;
  }

  processCommits() {
    return this.entries;
  }

  async readMergedPullRequests(releaseSha) {
    const {octokit} = this.github.getGitHubApi();
    const repository = {owner: this.github.repository.owner, repo: this.github.repository.repo};
    // コミットを先に読む。この後にマージされたPRは、一覧にだけ現れるので、見落としにならない
    const chain = await firstParentCommits(octokit, repository, this.targetBranch, releaseSha);
    const {release, merged} = await mergedSince(octokit, repository, this.targetBranch, releaseSha);
    const onBranch = new Set(chain.map(commit => commit.sha));
    const pullRequests = merged
      .filter(pr => pr !== release && (pr.merged_at > release.merged_at || onBranch.has(pr.merge_commit_sha)))
      .sort((a, b) => (a.merged_at < b.merged_at ? 1 : a.merged_at > b.merged_at ? -1 : b.number - a.number));

    const problems = [];
    const known = new Set(pullRequests.map(pr => pr.merge_commit_sha));
    for (const {sha, parents} of chain.filter(commit => !known.has(commit.sha))) {
      if (parents.length > 1) {
        problems.push(`マージコミット ${sha.slice(0, 7)} のPRが一覧に無い`);
      } else {
        this.logger.warn(`PRを通さずに入ったコミットなので、CHANGELOGに載せない: ${sha.slice(0, 7)}`);
      }
    }
    const result = [];
    for (const pr of pullRequests) {
      const {entries, problem, overridden} = readPullRequest({...pr, sha: pr.merge_commit_sha});
      if (problem) problems.push(`#${pr.number} ${problem}: ${pr.title}`);
      else this.logger.info(`読んだPR: #${pr.number}${overridden ? ' (説明文の上書き)' : ''} ${entries.map(entry => entry.message).join(' / ')}`);
      result.push(...entries);
    }
    if (problems.length > 0) {
      throw new Error(`${PLUGIN_NAME}: 読めなかったPRがあるので、版を決めない\n- ${problems.join('\n- ')}`);
    }
    return result;
  }
}

module.exports = {PLUGIN_NAME, TYPES, MergedPullRequests, readPullRequest};
