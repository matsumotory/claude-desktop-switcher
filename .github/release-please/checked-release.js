// リリースするコミットの中身が検査に合格していることを、タグを付ける前に確かめる。
//
// 検査はPRで流れ、mainへのpushでは流れない。mainに入っていることは、検査した証拠にならない。
// 別々に合格した2つのPRを合わせた中身は、だれも検査していないことがある。そこで、次のどちらかを求める。
// - リリースPRのheadの検査が全部合格し、リリースするコミットと中身 (tree) が同じ
// - リリースするコミット自身で、REQUIRED_CHECKSが全部合格している

// リリースに要る検査の名前。ワークフローのジョブの名前と同じにする
const REQUIRED_CHECKS = [
  'Run tests',
  'Clippy and rustfmt',
  'Build workspace (incl. desktop)',
  'Ban network crates (cargo-deny)',
  'release-notes-source',
  'Secret scan (gitleaks)',
];
const PASSED = ['success', 'skipped', 'neutral'];

// コミットの検査を名前ごとに見て、合格していないものを返す。流し直した検査は、いちばん新しい結果だけを見る
async function checkProblems(octokit, repository, sha, {onlyRequired}) {
  const runs = await octokit.paginate(octokit.checks.listForRef, {
    ...repository, ref: sha, filter: 'all', per_page: 100,
  });
  const latest = new Map();
  for (const run of runs) {
    // ほかのアプリが同じ名前で登録した結果は、証拠にしない
    if (run.app?.slug !== 'github-actions') continue;
    if (!latest.has(run.name) || latest.get(run.name).id < run.id) latest.set(run.name, run);
  }
  const state = run => run?.conclusion ?? run?.status ?? '結果が無い';
  const problems = REQUIRED_CHECKS
    .filter(name => latest.get(name)?.conclusion !== 'success')
    .map(name => `${name}: ${state(latest.get(name))}`);
  if (!onlyRequired) {
    for (const [name, run] of latest) {
      if (!REQUIRED_CHECKS.includes(name) && !PASSED.includes(run.conclusion)) problems.push(`${name}: ${state(run)}`);
    }
  }
  return problems;
}

async function requireChecked(github, candidate) {
  const {octokit} = github.getGitHubApi();
  const repository = {owner: github.repository.owner, repo: github.repository.repo};
  const treeOf = async sha => (await octokit.git.getCommit({...repository, commit_sha: sha})).data.tree.sha;
  const number = candidate.pullRequest.number;
  const head = (await octokit.pulls.get({...repository, pull_number: number})).data.head.sha;

  const sameTree = await treeOf(head) === await treeOf(candidate.sha);
  const headProblems = sameTree
    ? await checkProblems(octokit, repository, head, {onlyRequired: false})
    : ['リリースするコミットと中身が違う'];
  if (headProblems.length === 0) return `リリースPR #${number} のhead ${head.slice(0, 7)} の検査`;

  // 同じコミットでは、このリリースのジョブ自身も動いているので、決めた名前の検査だけを見る
  const ownProblems = await checkProblems(octokit, repository, candidate.sha, {onlyRequired: true});
  if (ownProblems.length === 0) return `リリースするコミット ${candidate.sha.slice(0, 7)} 自身の検査`;

  throw new Error([
    `リリースPR #${number} の中身が検査に合格したと確かめられないので、リリースしない`,
    `リリースPRのhead ${head.slice(0, 7)}:`, ...headProblems.map(problem => `- ${problem}`),
    `リリースするコミット ${candidate.sha.slice(0, 7)}:`, ...ownProblems.map(problem => `- ${problem}`),
  ].join('\n'));
}

module.exports = {REQUIRED_CHECKS, requireChecked};
