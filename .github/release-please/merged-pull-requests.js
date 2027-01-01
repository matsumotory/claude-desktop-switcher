// release-pleaseに、mainへマージしたPRだけを読ませるプラグイン。
//
// PRはマージコミットでマージするので、途中のコミットも全部mainに残る。標準の
// release-pleaseは途中のコミットも1件ずつ読み、同じ変更をCHANGELOGに何度も載せ、
// 途中のfeatや破壊的変更の印で版を上げる。途中のコミットの書き方を縛る代わりに、
// 版とCHANGELOGの入力を、PR1つにつきタイトル1つにする。
//
// マージコミットのメッセージは読まない。本文の括弧1つで解釈に失敗し、そのPRの変更が
// リリースから抜けることがあるためである。
const {ManifestPlugin} = require('release-please/build/src/plugin');
const {parseConventionalCommits} = require('release-please/build/src/commit');

const PLUGIN_NAME = 'merged-pull-requests';

// コミットの列から、targetBranchへマージしたPRを1件ずつ取り出す
function mergedPullRequests(commits, targetBranch) {
  const merged = [];
  const orphans = [];
  for (const commit of commits) {
    const pr = commit.pullRequest;
    if (!pr) {
      orphans.push(commit);
    } else if (pr.mergeCommitOid === commit.sha && pr.baseBranchName === targetBranch) {
      const number = `(#${pr.number})`;
      merged.push({
        ...commit,
        message: pr.title.includes(number) ? pr.title : `${pr.title} ${number}`,
      });
    }
  }
  return {merged, orphans};
}

class MergedPullRequests extends ManifestPlugin {
  async preconfigure(strategiesByPath, commitsByPath) {
    const paths = Object.keys(commitsByPath);
    if (paths.length !== 1) {
      // processCommitsはどのパッケージのコミットかを受け取らないので、分けて扱えない
      throw new Error(`${PLUGIN_NAME}: パッケージが1つの設定だけを扱える: ${paths.join(', ')}`);
    }
    this.commits = commitsByPath[paths[0]];
    return strategiesByPath;
  }

  processCommits() {
    const {merged, orphans} = mergedPullRequests(this.commits, this.targetBranch);
    for (const commit of orphans) {
      this.logger.warn(`PRに結び付かないコミットなので読まない: ${commit.sha.slice(0, 7)}`);
    }
    const result = [];
    for (const commit of merged) {
      const parsed = parseConventionalCommits([commit], this.logger);
      if (parsed.length === 0) {
        this.logger.warn(`タイトルに型が無いので、CHANGELOGに載らない: ${commit.message}`);
      } else {
        this.logger.info(`読んだPR: ${parsed.map(c => c.message).join(' / ')}`);
      }
      result.push(...parsed);
    }
    return result;
  }
}

module.exports = {PLUGIN_NAME, MergedPullRequests, mergedPullRequests};
