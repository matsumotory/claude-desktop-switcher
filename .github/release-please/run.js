// release.ymlから起動し、リリースの作成と、リリースPRの作成と更新を行う。
// release-please-actionは外のプラグインを登録できないので、release-pleaseを直接呼ぶ。
// 手順と、後のジョブへ渡す出力の名前 (release_createdとtag_name) は、actionと同じにする。
const fs = require('node:fs');
const {GitHub, Manifest, registerPlugin, VERSION} = require('release-please');
const {requireChecked} = require('./checked-release');
const {PLUGIN_NAME, MergedPullRequests} = require('./merged-pull-requests');
const {stopWorkflowCommands} = require('./runner-log');

const CONFIG_FILE = 'release-please-config.json';
const MANIFEST_FILE = '.release-please-manifest.json';

registerPlugin(PLUGIN_NAME, options =>
  new MergedPullRequests(options.github, options.targetBranch, options.repositoryConfig, options.logger));

async function loadManifest(github) {
  const manifest = await Manifest.fromManifest(
    github, github.repository.defaultBranch, CONFIG_FILE, MANIFEST_FILE);
  // 設定からプラグインが外れると、途中のコミットを読む標準の動作に黙って戻る
  if (!manifest.plugins.some(plugin => plugin instanceof MergedPullRequests)) {
    throw new Error(`${CONFIG_FILE}のpluginsに${PLUGIN_NAME}が無い`);
  }
  return manifest;
}

async function main({env = process.env, github} = {}) {
  console.log(`release-please ${VERSION}`);
  if (!github) {
    if (!env.RELEASE_PLEASE_TOKEN) throw new Error('RELEASE_PLEASE_TOKENが無い');
    const [owner, repo] = env.GITHUB_REPOSITORY.split('/');
    github = await GitHub.create({owner, repo, token: env.RELEASE_PLEASE_TOKEN});
  }
  const manifest = await loadManifest(github);
  const candidates = await manifest.buildReleases();
  for (const candidate of candidates) {
    console.log(`検査の証拠: ${await requireChecked(github, candidate)}`);
  }
  // createReleasesは候補を読み直す。その間に増えた候補を、確かめないままリリースしない
  manifest.buildReleases = async () => candidates;
  const releases = (await manifest.createReleases()).filter(Boolean);
  for (const release of releases) {
    fs.appendFileSync(env.GITHUB_OUTPUT, `release_created=true\ntag_name=${release.tagName}\n`);
    console.log(`作ったリリース: ${release.tagName}`);
  }
  // リリースを作った後の状態を読み直してから、次のリリースPRを作る
  const pullRequests = (await (await loadManifest(github)).createPullRequests()).filter(Boolean);
  for (const pullRequest of pullRequests) {
    console.log(`リリースPR: #${pullRequest.number} ${pullRequest.title}`);
  }
}

module.exports = {loadManifest, main};

if (require.main === module) {
  stopWorkflowCommands();
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
