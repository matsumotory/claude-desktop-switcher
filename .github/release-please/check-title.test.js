const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// ワークフローと同じに、イベントのファイルだけを渡して起動する
function check(title, body = null) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'check-title-')), 'event.json');
  fs.writeFileSync(file, JSON.stringify({action: 'edited', pull_request: {number: 12, title, body}}));
  const result = spawnSync(process.execPath, [path.join(__dirname, 'check-title.js')], {
    env: {PATH: process.env.PATH, GITHUB_EVENT_PATH: file}, encoding: 'utf8',
  });
  return {status: result.status, output: result.stdout + result.stderr};
}

test('型の一覧にあるタイトルは通る', () => {
  for (const title of [
    'fix(core): 直す', 'feat!: 形式を変える', 'docs: 説明を直す', 'revert: 戻す', 'build(deps): bump x',
    'chore(deps): bump the cargo group across 1 directory with 10 updates', 'chore(main): release 0.26.0',
    'fix(core): `a(b(c))`と"引用"と$(id)を直す',
  ]) {
    assert.equal(check(title).status, 0, title);
  }
  assert.match(check('feat(core)!: 形式を変える').output, /- \[破壊的変更\] feat\(core\)!?: 形式を変える/);
});

test('リリースのときに読めないタイトルは落ちる', () => {
  for (const title of [
    '不具合を直した', 'Revert "feat(core): 足す"', 'Fix: 直す', '修正: 直す', 'fix(core)：直す', 'fix(core) 直す', 'fix:',
    'BREAKING CHANGE: 形式を変える',
  ]) {
    const {status, output} = check(title);
    assert.equal(status, 1, title);
    assert.match(output, /^::error::タイトルを/);
  }
});

test('タイトルを含む行より前で、ログの行を命令として読むのを止める', () => {
  for (const title of ['fix(core): 直す', 'だれでも書ける: 文字列']) {
    const lines = check(title).output.split('\n');
    const stop = lines.findIndex(line => /^::stop-commands::[0-9a-f-]{36}$/.test(line));
    assert.notEqual(stop, -1);
    assert.ok(lines.slice(0, stop).every(line => line === '::error::タイトルを、CHANGELOGの項目として読めない'));
  }
});

test('説明文の上書きは、リリースのときと同じに、タイトルの代わりに読む', () => {
  const block = text => `BEGIN_COMMIT_OVERRIDE\n${text}\nEND_COMMIT_OVERRIDE`;
  assert.equal(check('不具合を直した', block('fix(core): 直す\n\nfeat(cli): 足す')).status, 0);
  const {status, output} = check('fix(core): 直す', block('直した'));
  assert.equal(status, 1);
  assert.match(output, /説明文のBEGIN_COMMIT_OVERRIDEの中を/);
});

test('イベントのファイルを読めなければ落ちる', () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'check-title.js')], {
    env: {PATH: process.env.PATH, GITHUB_EVENT_PATH: '/nonexistent'}, encoding: 'utf8',
  });
  assert.equal(result.status, 1);
});
