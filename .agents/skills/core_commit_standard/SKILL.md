---
name: commit_standard
description: Defines the standard format and rules for git commit messages in this project.
---

# Commit Message Standard

This project uses a standardized git commit message format based on Conventional Commits, with an added touch of our project's specific context.

## Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

## Rules

### 1. Type
Must be one of the following:
- `feat`: A new feature (e.g., adding a new user profile section)
- `fix`: A bug fix (e.g., fixing tooltip text)
- `docs`: Documentation only changes (e.g., updating README, SPECIFICATION, or USER_GUIDE)
- `style`: Changes that do not affect the meaning of the code (white-space, formatting, missing semi-colons, etc)
- `refactor`: A code change that neither fixes a bug nor adds a feature
- `perf`: A code change that improves performance
- `test`: Adding missing tests or correcting existing tests
- `chore`: Changes to the build process or auxiliary tools and libraries such as documentation generation
- `ci`: Changes to GitHub Actions workflows and CI scripts
- `revert`: Reverting a change that is already on `main`

### 1.1 リリースへの影響(release-please・超重要)

このリポジトリは release-please で版を管理する。**`fix:` / `feat:` / `perf:` / `revert:` / 破壊的変更(`!` または `BREAKING CHANGE`)のいずれかが `main` に入ったときだけ**リリース PR が起票され、マージすると署名・公証つき DMG をビルドして GitHub Release を切る。`docs:` / `chore:` / `style:` / `refactor:` / `test:` / `ci:` は版を上げず、リリース PR を作らない。

判断基準は「**出荷するアプリ本体(`crates/`)を変えるか**」であって、概念的に bug fix かどうかではない:

- `crates/`(core / cli / desktop のロジック)を変える → `fix:` / `feat:`(= リリース対象)
- `website/`(LP)・`docs/`・`README` だけ、または `.agents/` のスキル・CI 補助だけ → **`docs:` か `chore:` を使う。`fix:` / `feat:` は使わない**

理由: LP は GitHub Pages で**アプリのリリースとは独立にデプロイ**される。LP やドキュメントだけの変更で `fix:` を使うと、アプリのコードは何も変わっていないのに版が上がり、中身が前バージョンと同一の DMG をリリースしてしまう(2026-06-29、技術コラムとスクショを `fix(website)` で積んだ結果、ドキュメントだけの 0.9.2 リリース PR が起票された)。LP の不具合(リンク切れ・レイアウト崩れ)を直すときも、`crates/` を触らないなら `docs(website):` を使う。

例:
- `docs(website): 技術コラムを平易な説明文に書き直す`(LP のみ → リリースされない)
- `docs: USER_GUIDE に環境切替の手順を追記する`(docs のみ → リリースされない)
- `fix(core): プロファイル名検証で日本語を許可する`(アプリ変更 → リリース対象)

### 1.2 途中のコミットの件名

PRはマージコミットでマージするので、PRの中の途中のコミットも `main` に残る。release-pleaseは、マージコミットと途中のコミットを区別せずに、全部のメッセージを読む。そこで、release-pleaseに読ませる型は、マージコミットの件名になる**PRのタイトル**にだけ付ける。上の1.1で選ぶ型も、PRのタイトルの型である。

| 書く場所 | 件名 | 例 |
|---|---|---|
| PRのタイトル (マージコミットの件名) | 1の型のどれか。リリースする変更なら `feat` `fix` `perf` `revert` のどれか | `fix(core): 起動中の環境の削除を拒否する` |
| 途中のコミットのうち、`crates/` を変え、`refactor` `style` `test` に当たらないもの。機能の一部になる関数の追加、性能の改善、途中のコミットの取り消しも含む | 型を付けず、scopeと要約だけ | `core: 削除の前に起動中かどうかを調べる` |
| 途中のコミットのうち、それ以外 | `docs` `test` `refactor` `style` `chore` `ci` のどれか | `test(core): 起動中の環境を削除する試験を足す` |

- 途中のコミットには、`feat` `fix` `perf` `revert` の型、`!`、`BREAKING CHANGE:`、`Release-As:` を書かない。書くと、CHANGELOGに同じ変更が二重に載るか、途中の `feat` で `fix` のPRがminorに上がるか、途中の `!` でmajorに上がる。PRの中だけで起きて直した不具合も、利用者に届いた不具合の修正としてCHANGELOGに載る
- 型を付けない件名では、scopeを必ず書く。2つ以上のcrateにまたがるときは、主に変えたcrateのscopeを書く
- コミットが1つだけのPRでは、そのコミットの件名がPRのタイトルの初期値になる。タイトルは、型を付けて書き直す
- 途中のコミットにだけ `fix` を付け、PRのタイトルに付けない形は採らない。release-pleaseはコミットを日時の新しい順に読み、最後のリリースのコミットで止まる。リリースより前に作ったコミットを、リリースの後にマージすると、そのコミットは読まれず、CHANGELOGから抜ける

マージの前に確かめるコマンドは `core_pr_merge_checklist` の「マージ実行手順 (自律)」節に、混ざっていたときの対処は同じ文書の「release-pleaseが読むコミット」節に書いてある。

### 2. Scope (Optional but Recommended)
Indicates the area of the codebase the commit affects. Common scopes in this project:
- `core`: `csw-core` library (profile / switcher / linker / keychain / platform)
- `cli`: `csw-cli` command-line interface
- `desktop`: `csw-desktop` Tauri GUI (tray, settings UI)
- `ci`: GitHub Actions workflows, release tooling
- `docs`: SPECIFICATION / USER_GUIDE / README
- `website`: landing page (`website/`)

### 3. Subject
- Use the imperative, present tense: "change" not "changed" nor "changes".
- Don't capitalize the first letter.
- No dot (.) at the end.
- Keep it concise (under 50 characters if possible).

### 4. Body
- Just like in the subject, use the imperative, present tense: "change" not "changed" nor "changes".
- The body should include the motivation for the change and contrast this with previous behavior.
- Wrap the body at 72 characters.

### 5. Footer (Optional)
- Reference issue tracker IDs if applicable.
- Note any BREAKING CHANGES here.

## Example (PR title and description)

feat(auth): add OAuth login support

Implement Google and GitHub OAuth providers for faster
user onboarding and integrate them into the login screen.
```

## Agent Instructions
When you are asked to commit changes, ALWAYS reference this skill and follow the format precisely. Put only changes that one reason explains into one commit, and split changes with different reasons into separate commits, even when they touch the same file. Every commit stays on `main`, so the reason for each change and the order of the fixes can be read later from `git log`.

**CRITICAL RULE FOR THE AGENT (Claude Code):**
1. All commit subjects and bodies MUST be written in **Japanese (日本語)**, regardless of the prompt language. The `<type>(<scope>)` prefix remains in English.
   Example (PR title): `feat(core): プロファイル複製コマンドを追加`. Commits inside the PR follow 1.2, e.g. `core: プロファイルを複製する関数を足す`.
   Commit only when the user asks. End commit messages with the trailer `Co-Authored-By: Claude <noreply@anthropic.com>`.
2. **Untracked Files Check**: Before committing, ALWAYS ensure you haven't forgotten to stage newly created files (e.g., new workflow files, reports, components). Do not blindly use `git add file1 file2` without considering if you created `file3` during the task. Use `git add .` or explicitly add all relevant new files.
3. **対話エディタの回避**: Claude Code の Bash ツールは対話的エディタを開けないため、`git merge` や `git commit`（マージコミット等）でエディタが起動するとハングする。以下の対策を**必ず**実施すること：
   - `git merge` → `git merge --no-edit <branch>` を使用
   - `git commit`（マージコミット等） → `GIT_EDITOR=true git commit --no-edit` を使用
   - **絶対にエディタが開くコマンドを素のまま実行しないこと**

## Branch Strategy

### 命名規則
- `feat/<short-description>` — 新機能
- `fix/<short-description>` — バグ修正
- `refactor/<short-description>` — リファクタリング
- `docs/<short-description>` — ドキュメント変更

### 運用ルール
1. **すべての変更**（コード・ドキュメント・plan ファイル含む）は必ず feature ブランチで作業する
2. PR を作成し、CI（`cargo fmt` / `cargo clippy` / `cargo test`）が全てパスしてからマージする
3. `main` への直接 push は禁止（GitHub branch protection rule で物理的に阻止されており例外はない）。ドキュメントのみの変更も feature ブランチ + PR 経由でマージする。詳細は [CLAUDE.md](../../../CLAUDE.md) の Branch Strategy Enforcement
