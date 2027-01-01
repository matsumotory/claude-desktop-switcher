const {randomUUID} = require('node:crypto');

// この後に出すログの行を、ランナーが命令として実行しないようにする。PRのタイトルはだれでも書け、
// ログにも出す。ランナーは、行の途中にある命令も実行するので、前に文字を付けるだけでは防げない。
// 止めた命令は、同じ乱数の行でしか戻せない。GITHUB_OUTPUTのファイルへの書き込みは、止まらない
function stopWorkflowCommands() {
  console.log(`::stop-commands::${randomUUID()}`);
}

module.exports = {stopWorkflowCommands};
