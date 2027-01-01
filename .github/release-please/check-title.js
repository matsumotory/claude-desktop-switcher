// PRのタイトルを、リリースのときと同じ関数で読み、読めなければ失敗する。pr-title.ymlから起動する。
// 読めないタイトルのPRがmainに入ると、run.jsが止まり、次のリリースPRを作れなくなる。
const fs = require('node:fs');
const {TYPES, readPullRequest} = require('./merged-pull-requests');
const {stopWorkflowCommands} = require('./runner-log');

// タイトルと説明文は、だれでも書ける。シェルを通さず、イベントのファイルから読む
function checkTitle(eventPath) {
  const pr = JSON.parse(fs.readFileSync(eventPath, 'utf8')).pull_request;
  const {entries, problem, overridden} = readPullRequest(pr);
  const source = overridden ? '説明文のBEGIN_COMMIT_OVERRIDEの中' : 'タイトル';
  if (problem) {
    return {ok: false, annotation: `::error::${source}を、CHANGELOGの項目として読めない`, lines: [
      `理由: ${problem}`,
      '「型(scope): 要約」の形で書く。例: fix(core): 環境の削除を拒否する',
      'Write the PR title as "type(scope): summary", for example "fix(core): reject deleting a running profile".',
      `型 / types: ${TYPES.join(', ')}`,
      'タイトルを直すと、この検査は自動で流れる。流し直し (re-run) は、直す前のタイトルを読む。',
      'Editing the title starts this check again. A re-run reads the title from before the edit.',
    ]};
  }
  return {ok: true, lines: [
    `${source}を、次のとおり読んだ:`,
    ...entries.map(entry => `- ${entry.breaking ? '[破壊的変更] ' : ''}${entry.message}`),
  ]};
}

module.exports = {checkTitle};

if (require.main === module) {
  const {ok, annotation, lines} = checkTitle(process.env.GITHUB_EVENT_PATH);
  // 注釈だけを命令として出す。この後の行には、だれでも書ける文字列が入る
  if (annotation) console.log(annotation);
  stopWorkflowCommands();
  console.log(lines.join('\n'));
  if (!ok) process.exitCode = 1;
}
