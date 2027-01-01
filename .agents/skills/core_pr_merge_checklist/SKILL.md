---
name: core_pr_merge_checklist
description: PR をマージする際のレビュー・マージ実行チェックリスト (Rust + Tauri v2 / CSW)。スコープ外変更・安全装置の格下げ・テスト負債・高リスクインフラファイル改変を検出し、CI green を確認したうえで自律的にマージコミットでマージする手順を定義する。
---

# PR マージチェックリスト

PR (自分・他エージェント・共同作業者が作成したもの) をマージ可否判断し、実際にマージするまでのプロトコル。CSW は Rust + Tauri v2 macOS アプリ。verification の一次経路は CI (cargo がローカルに無い env がある)。

## 発動条件

- PR をマージしようとするとき / マージ可否を判断するとき。
- レビュー (`/code-review`) が一巡し、指摘対応が済んだ後の最終ゲートとして。

## 0. マージ前の前提 (常に)

- worktree (`.claude/worktrees/<name>`) で作業する。primary checkout は読まない・触らない。
- 参照前に必ず `cd <repo> && git fetch origin main`。ローカル checkout は信用しない。
- `main` に直接 push しない。マージは PR 経由 (`gh pr merge`) のみ。

## 1. スコープの厳密確認

PR の全 diff がタイトル・説明の目的と一致しているか確認する。

> [!CAUTION]
> **スコープ外の変更は最大のリスク**。「ついで修正」で無関係なインフラ設定が混入する事故は実際に起きる。diff を端から端まで読む。

- [ ] 全 diff が PR タイトル・説明の目的と合致しているか
- [ ] 無関係な「ついで修正」が混入していないか (リファクタ・依存追加・設定変更)
- [ ] **想定外の大量削除がないか** (関数・テスト・ガードのまとめ消し)
- [ ] 高リスクインフラファイルの変更に特に注意 (下記)

### 高リスクインフラファイル (CSW)

これらが diff に含まれたら、変更理由が PR の目的と直結しているか必ず精査する:

- `crates/desktop/tauri.conf.json` — CSP / 権限 / バンドル / 署名設定
- `crates/desktop/capabilities/*` — Tauri v2 capability (コマンド許可範囲)
- ルート・各 crate の `Cargo.toml` — 依存追加 / feature / edition (2024)
- `.github/workflows/release.yml`・署名 / entitlement / notarization 関連
- `.github/workflows/{test,build,security}.yml` — CI 定義そのもの

## 2. 安全装置の緩和検出 (Rust 視点)

既存の防御ロジック・エラーハンドリングが弱められていないか確認する。以下は **格下げの臭い**:

- [ ] `Result` / `Option` → `unwrap_or_default()` でエラーを握り潰していないか
- [ ] `.expect()` / 明示的なエラー伝播 → silent return (`return Ok(())` / 早期 return) への置換
- [ ] `#[allow(...)]` を足して clippy / コンパイラ warning を黙らせていないか (追加時はユーザー承認必須)
- [ ] CSP / capability の wildcard 化 (`"*"`, 過剰な scope, `dangerous*` の追加)
- [ ] 入力バリデーション・権限ガード・パス検証の削除や緩和
- [ ] `unsafe` ブロックの新規追加 (正当性が説明されているか)

> [!CAUTION]
> セキュリティ / プライバシー / 倫理を「楽だから」で交換しない。安全装置の緩和が見つかったら、利便性を理由にした緩和は却下する。

## 3. テストの健全性

テスト負債を増やす変更を防止する。

> [!IMPORTANT]
> **安直なテスト無効化は禁止**。テストを落とす / 飛ばすなら代替カバレッジの作成が必須。

- [ ] `#[ignore]` が追加されていないか
- [ ] `#[cfg(not(test))]` や条件付きコンパイルでテスト経路を握り潰していないか
- [ ] テストの削除は、同等以上の代替カバレッジがある場合のみ許容
- [ ] アサーションの弱体化 (`assert_eq!` → 緩い条件 / コメントアウト) がないか
- [ ] ロジックは `crates/core` (csw-core) にテストが付いているか

## 4. CI 状態の確認

CSW の CI ジョブ構成を踏まえて判定する:

- **Test** (`test.yml`): `cargo test --workspace --exclude csw-desktop` (= core + cli)
- **Build** (`build.yml`): `cargo build --workspace` (desktop 含む全 crate)
- **Security** (`security.yml`): gitleaks による secret scan

チェック:

- [ ] 上記 CI ジョブが全て green か (`gh pr checks <num>` で確認)
- [ ] 失敗が main 既存の問題か、この PR 起因かを区別する
- [ ] **PR 起因の失敗があるまま絶対にマージしない**
- [ ] secret scan (gitleaks) の指摘は最優先で対処

> [!NOTE]
> CI test は desktop を除外、build は desktop を含む。desktop (Tauri) 側のコンパイルエラーは Test を素通りし Build で初めて落ちる。Tauri 関連の変更があるときは Build の結果を必ず確認する。

## 5. ローカル / pre-push 品質ゲート

CI に clippy / fmt ジョブは無い。これらは push 前のローカル検証で担保する (cargo が無い env では CI build/test 通過 + diff レビューで代替):

- [ ] `cargo fmt --check` — フォーマット差分なし
- [ ] `cargo clippy --workspace --all-targets -- -D warnings` — warning ゼロ
- [ ] `cargo build --workspace` / `cargo test --workspace` — 通過
- [ ] GUI 挙動に関わる変更は `cargo tauri dev` で実機確認 (可能なら)

## 6. レビュー指摘の反映

- [ ] `/code-review` のインライン指摘を確認し、妥当な指摘は反映する
- [ ] 言語ルール違反 (コメント / doc の言語統一) の指摘は必ず対応する
- [ ] spec に影響する変更は `docs/SPECIFICATION.md` (canon) と整合しているか
- [ ] セッション計画は `docs/proposals/` と矛盾していないか

## マージ判定フロー

```
PR の diff を端から端まで確認
  ├─ スコープ外の変更あり        → ❌ 修正要求 or 部分取り込み
  ├─ 安全装置の格下げあり        → ❌ 却下 (セキュリティ/プライバシー)
  ├─ 高リスクインフラ改変が無根拠 → ❌ 説明を求める / 却下
  ├─ #[ignore] 等のテスト無効化  → ⚠️ 代替カバレッジ無しなら修正要求
  ├─ CI 失敗 (PR 起因)           → ❌ 修正するまでマージ不可
  └─ 上記すべてクリア + CI green  → ✅ マージ実行 (下記)
```

## マージ実行手順 (自律)

> [!IMPORTANT]
> **CI が green になったら、確認を取らず自律的にマージする**。条件を先に決めてあるので、マージのたびに確認しない。
> マージコミット (`--merge`) でマージし、squashとrebaseは使わない。squashはブランチのコミットを1つにつぶすので、途中の変更の理由、直した順番、試して採らなかった方法が、mainの `git log` から辿れなくなる。PRごとに1件で読むときは `git log --first-parent`、PRの全体を戻すときは `git revert -m 1 <マージコミット>` を使う。

1. worktree で head ブランチを checkout する
2. `git merge origin/main --no-edit` で最新 main を取り込む
3. マージ後の diff を再レビューし、**想定外の大量削除 / コンフリクト解決ミスが無いか**確認する
4. `git push`
5. CI が全ジョブ green になるまで待つ (`gh pr checks <num>` を監視。green を待たずにマージしない)
6. PRのタイトルの型が、PRの全体で利用者に届く変更と合っているかを確かめる。版とCHANGELOGは、このタイトルから作る (`core_commit_standard` の1.1と1.2)。説明文に `BEGIN_COMMIT_OVERRIDE` の行があれば、タイトルの代わりに、`END_COMMIT_OVERRIDE` の行までの中身から作るので、その中身も確かめる。外部の人のPRでも同じに働く
7. `gh pr merge <PR番号> --merge` でマージする。マージコミットの件名と本文は、リポジトリの設定で、PRのタイトルと説明文になる
   - **`--subject` と `--body` は渡さない。** タイトルをコマンドに書き写すと、タイトルの中のバッククォートや `$(...)` を、マージする人のシェルが実行する
   - **`--admin` / `--no-verify` は使わない** (保護・検証をバイパスしない)
   - **`--delete-branch` は付けない**
8. マージ後、primary checkout で `git pull origin main` してローカル main を同期する
9. 作業 worktree を `git worktree remove` で片付ける

### 文言/コピー変更の自律マージゲート

LP / docs / README / UI コピーのみを変える PR は、CI (cargo のビルド・テスト) がそのまま品質ゲートにならない。この場合は次の 2 条件を両方満たしたら、確認を取らずマージまで自律で進めてよい。

- **変更が純粋な文言/コピーである**: ロジック・事実関係・プロダクトポジショニングの転換を含まない。
- **該当スキルの出荷前チェックを実測エビデンス付きで通す**: 眺めただけでは不可。
  - レンダリングされる LP/UI コピー: `japanese-typography-qa` / `design-taste-frontend` の出荷前チェックリストを、ヘッドレスブラウザの実寸 (desktop + モバイル幅) で数値確認する (横溢れなし・孤立行なし等)。
  - Markdown の docs/README: `docs_impl_consistency_audit` (実装との整合) と日本語の自然さ校正 (`japanese-typography-qa` §8.1 の校正パス) を通し、全サーフェスへの伝播 (`propagate-changes-to-all-surfaces`) を確認する。

どちらか一方でも欠けるとき (スキル QA が通らない・検証できない、ロジック/事実/ポジショニングに踏み込む、不可逆で影響が大きい) は自律を止めて確認する。確認するときも推奨を先に添える。

## 部分取り込みパターン

PR の一部だけが有用な場合:

1. 有用な変更だけを cherry-pick or 手動再実装で取り込む
2. PR にクローズ理由をコメントで明記する
3. 取り込んだ変更 / 除外した変更を区別して記述する

## リリース PR (release-please) のマージ

タイトルに `fix:` / `feat:` / `perf:` / `revert:` / 破壊的変更の `!` が付いた PR を main へマージすると、release-please が `chore(main): release X.Y.Z` という PR を自動起票する。これは版更新 (`Cargo.toml` / `crates/desktop/tauri.conf.json` / `.release-please-manifest.json`) と`CHANGELOG.md`を生成する。担当エージェントが対象版の英語ファイルを追加し、**アプリのコードは含めない** (機能は各 `feat`/`fix` PR で CI 済み)。

> [!IMPORTANT]
> **リリースも確認を取らず自律的に行う。** ただし公開・巻き戻し困難な操作なので、実行前に必ず正しさを検証する (下記「リリース前の正しさ検証」)。検証を飛ばして機械的に進めることはしない。

### リリース前の正しさ検証 (実行前に必ず検証)

release PR をマージする前に以下を必ず検証する。「ジョブが green だった」だけでは正しさの証明にならない。

- [ ] release PR の版更新 (`Cargo.toml` / `tauri.conf.json` / `.release-please-manifest.json`) と `CHANGELOG.md` が、対象コミットを正しく反映しているか。
- [ ] `CHANGELOG.md` に、同じ変更が二重に載っていないか、`feat` `fix` `perf` `revert` のPRが抜けていないか。最新の `Release Please` のrunのログにある「読んだPR」の行と照らす。ほかのPRがコミットごと引き継いだPRも、この行に出る (`git log --first-parent` には出ない)。
- [ ] 最新の `Release Please` のrunが成功しているか。失敗している間のリリースPRは、古い内容のまま残っている。そのままマージすると、後から入ったPRが、どの版のCHANGELOGにも載らない。先にrunを成功させる。
- [ ] 版の semver 昇格が妥当か (`feat` → minor, `fix` → patch, 破壊的変更 → major)。
- [ ] release PR が直近の main の内容を取り込んでいるか (`release.yml` の実行成功・PR の `updatedAt` を確認)。

これらを満たさない疑義が見つかったら、その場でマージを止めて原因を確認する。それ以外の通常経路では確認を挟まない。

### なぜ通常マージが BLOCKED になるか

このリリース PR は GitHub の bot (`GITHUB_TOKEN`) が作るため、GitHub のループ防止で `pull_request` ワークフローが発火しない。結果、必須チェック (Build / Test / Lint / Secret scan) が一つも付かず、`mergeStateStatus` が `BLOCKED` になる (`mergeable` は `MERGEABLE` のまま)。

### 正しい手順 (`--admin` を使わない)

`main` の branch protection は `enforce_admins:false` なので `--admin` で押し込むことは可能だが、**使わない**。必須の検査を通さずにリリースすることになる。代わりに必須チェックを実際に走らせてから通常マージする:

1. `git fetch origin release-please--branches--main`
2. worktreeを切り、releaseブランチ (`release-please--branches--main`) に `git merge origin/main --no-edit` でmainを取り込み、対象版の英語ファイルを追加してpushする。release-pleaseは、リリースPRの本文が変わらないとブランチを更新しないので、後から `docs` のPRが入ると、ブランチがmainより遅れる。遅れたままマージすると、リリースの前の確認で止まる。下の「リリースノートの日英併記」の形式を守り、manifestとCHANGELOGの版に合わせる。この実ユーザーのpushで必須チェックも発火する。
   (CI ワークフローは `on: pull_request` で paths フィルタが無いため、実ユーザーの push が `synchronize` で必須チェックを発火させる。取りこぼした CHANGELOG エントリがあればこの commit で追記してもよい。)
3. `gh pr checks <PR番号>` の**全部**が green・`mergeStateStatus` が `CLEAN` になるのを待つ。ブランチの保護が求める検査だけが通ってもマージできるが、ほかの検査が途中か失敗のままだと、リリースの前の確認で止まる。
4. マージの直前に、ブランチがmainを含むことを `git fetch origin && git merge-base --is-ancestor origin/main origin/release-please--branches--main` で確かめる。失敗したら2に戻る。続けて `gh pr merge <PR番号> --merge` でマージする (**`--admin` なし**)。
5. マージ後の後始末 (worktree/branch 撤去、primary で `git pull origin main`)。

### リリースの前に検査の結果を確かめる仕組み

`release.yml` は、タグを付ける前に、`.github/release-please/checked-release.js` で検査の結果を確かめる。mainに入っていることは、検査した証拠にしない。次のどちらかを満たさなければ、リリースもリリースPRも作らずに失敗する。

- リリースPRのheadの検査が全部合格していて、リリースするコミットと中身 (tree) が同じである。通常の手順では、こちらを満たす
- リリースするコミット自身で、要る検査 (`REQUIRED_CHECKS`) が全部合格している

リリースPRの検査の後に、ほかのPRがmainに入ると、1つ目を満たさない。その中身を、次の手順で検査してから流し直す。

1. リリースPRのマージコミットに、検査のためのブランチを作る: `git push origin <マージコミット>:refs/heads/check-release-X.Y.Z`
2. 検査を流す: `for w in test lint build deny test-release-notes; do gh workflow run "$w.yml" --ref check-release-X.Y.Z; done`
   (gitleaksは、mainへのpushで、このコミットに流れている)
3. 全部合格したら、失敗した `Release Please` のrunを `gh run rerun <id>` で流し直し、検査のためのブランチを消す

検査に落ちたら、そのリリースを取りやめる。

1. リリースPRのマージを `git revert -m 1 <マージコミット>` で戻すPRを入れる。タイトルは `chore(release): X.Y.Zのリリースを取りやめる` にする。`revert:` にするとCHANGELOGに載り、GitHubのRevertのボタンが付ける `Revert "..."` は読めずに止まる
2. 不具合を直すPRを入れる
3. リリースPRから `autorelease: pending` のラベルを外し、その後で、最新の `Release Please` のrunを `gh run rerun <id>` で流し直す。外す前の実行は、取りやめたリリースで止まっている。流し直すと、同じ変更と直しを入れたリリースPRを作り直す

### マージ後のリリースビルド監視

マージすると `Release Please` (`release.yml`, `on: push main`) が走り、`release-please` ジョブが tag `vX.Y.Z` と GitHub Release を作成し、続けて `build-mac-dmg` (署名・公証つき universal DMG) と `publish-csw` (署名・公証つき `csw` バイナリ添付) が走る。

- [ ] `gh run view <id>` で全ジョブ green を確認する。
- [ ] `gh release view vX.Y.Z` で Release が draft/prerelease でなく、`*_universal.dmg` と `csw` が添付されていることを確認する。
- [ ] 署名・公証やアセット添付が落ちたら green になるまでデバッグする (成功を仮定しない)。リリースは作られたのに、DMG、`csw`、SBOMのどれかが無いときは、`gh workflow run release.yml --ref main -f tag=vX.Y.Z` で作り直す。タグの中身をビルドして添付し、同じ名前のファイルを置き換える。リリースもリリースPRも作らない。全部のジョブが通るのは、英語の変更内容のファイルがあるv0.24.7以降である。それより前の版では、リリースノートのジョブが、本文を書き換える前に失敗する。
- [ ] DMG と `csw` バイナリを実際にダウンロードして署名・公証・staple を実機検証する (`stapler validate` / `spctl` / `codesign --verify --deep --strict` + hardened runtime。CLI バイナリは `spctl -t exec` が "not an app" と返るのが正常)。「ジョブ green = 公証済み」と仮定しない。

### リリースノートの日英併記 (ユーザー向け面・必須)

GitHub Release本文は利用者が読むため、日本語の変更内容・英語の変更内容・添付ファイルの説明をそろえる。コミットと`CHANGELOG.md`は開発者向けなので日本語のままとする。

- [ ] **リリースPRのマージ前に英語を保存する。** `.github/release-notes/vX.Y.Z.en.md`の先頭を`# vX.Y.Z`とし、空行のあとに`## Changes (English)`と対象版の変更説明を書く。担当エージェントが実際の変更を確認して英語で要約する。CIで翻訳を生成したり、外部AIや新しい秘密情報を使ったりしない。
- [ ] `python3 .github/scripts/release_notes.py --validate-current`を実行する。manifestの版と一致するファイル、空でない英語節、対象版のCHANGELOGが必要になる。`Test release notes`がPRでも検査し、`release.yml`はrelease-pleaseによるタグ作成・公開の前に同じ検査を行う。版が変わったら英語ファイルもその版に合わせる。
- [ ] **通常のリリースでは追加のdispatchをしない。** `release.yml`の最後の`release-notes`ジョブが、全アセットジョブの後で日本語の変更内容・保存済み英語・配布物説明を書き、本文を読み直して一致を確認する。GITHUB_TOKENによる公開でも、同じrun内のworkflow_callなので実行される。
- [ ] **公開済みの版の補完・訂正は英語ファイルのPRで行う。** mainへ入った変更ファイルの版だけを対象に、既存リリース本文を更新する。リリースがまだ無ければ作成せずスキップする。タグ・バイナリ・添付ファイルには触れない。過去の版を一括で書き換えない。復旧用の手動起動は`gh workflow run release-notes.yml --ref main -f tag=vX.Y.Z`で、同じ保存済みファイルを使う。
- [ ] run成功後に`gh release view vX.Y.Z`で3節と対象版の変更を確認する。本文が空なら`CHANGELOG.md`の該当節から復元する。既存の日本語節は保持し、英語節は保存済みファイルで更新するため、再実行しても重複しない。
- [ ] `Verify release notes`は人やPATによる公開・編集時の追加ガードとして残す。GITHUB_TOKENによる編集で発火しなくても、本文を更新するジョブ自身が空でない英語節と書き戻した本文の一致を必須にする。
- **tauri-actionにtagNameを戻さない。** 既存リリース本文を空で上書きした過去の原因である。ビルドとアセット添付を本文更新から分離し、本文は最後に書く。

版とCHANGELOGをPRのタイトルから作る仕組みは、末尾の「版とCHANGELOGの作り方」節を参照。


## 追記: 自律マージ・release-please・CI 課金

このセクションは、上記の手順を運用する際に踏み外しやすい 2 点 (版とCHANGELOGの作り方 / macOS CI の課金事故) を規則として補う。マージ実行そのものの手順は「マージ実行手順 (自律)」節、release PR の扱いは「リリース PR (release-please) のマージ」節を一次情報とする。

### 版とCHANGELOGの作り方

`release.yml` は、`.github/release-please/run.js` からrelease-pleaseを呼ぶ。標準のrelease-pleaseは、`main` にある途中のコミットも1件ずつ読む。マージコミットでマージすると、同じ変更がCHANGELOGに何度も載り、途中の `feat` や `!` で版が上がる。これを、途中のコミットの書き方を縛って防ぐことはしない。同じ場所のプラグイン `merged-pull-requests` が、`main` へマージしたPR1つにつき、タイトル1つだけをrelease-pleaseに渡す。

- **読むもの**: 前のリリースの後に `main` へマージしたPRのタイトル。GitHubのマージ済みのPRの一覧から読むので、ほかのPRがコミットごと引き継いだPRも1件として載る。マージした後にタイトルを直すと、次の実行は直したタイトルを読む
- **読まないもの**: 途中のコミットと、マージコミットのメッセージ。PRの説明文も、次の項目の2つの行の間を除いて読まない
- **分けられない2つの変更を、1つのPRで載せるとき**: PRの説明文に、`BEGIN_COMMIT_OVERRIDE` だけの行と `END_COMMIT_OVERRIDE` だけの行を置く。片方しか無いときと、文の途中にこの語があるときは、読まない。書式の例としてコードブロックの中に書いたときは、読む。その間に、CHANGELOGへ載せる変更を `fix(core): ...` の形で書く。変更と変更の間は空行を入れる。この場合は、タイトルの代わりに、その中の行を読む
- **失敗して止まるとき**: プラグインが設定から外れたとき、マージコミットのPRが一覧に無いとき、「型(scope): 要約」の形で読めないタイトルか、`core_commit_standard` の一覧に無い型のタイトルがあるとき。タイトルは、PRを開いたときと直したときに、`PR title` のワークフローが同じ関数で確かめる。ほかのPRのコミットを引き継ぐときは、引き継ぐ元のPRのタイトルも読める形にする。元のPRも、コミットがmainに入った時点でマージ済みになり、タイトルを読まれる。リリースPRは作らず、更新もしない。止まっている間は、前に作ったリリースPRをマージしない

**検証**: マージの後は、`Release Please` のrunのログで「読んだPR」の行を見て、リリースPRのCHANGELOGにPRの変更が1件だけ載っているかを確かめる。PRを通さずに入ったコミットは、CHANGELOGに載せず、警告としてログに出る。

**復旧** (リリースPRをマージする前): 読めないPRや型を間違えたPRがあれば、GitHubでそのPRのタイトルを直し、最新の `Release Please` のrunを `gh run rerun <id>` で流し直す。`main` のコミットは書き換えない。

**復旧** (リリースした後): タイトルを直しても、前のリリースより前にマージしたPRは読まれない。その変更は次の版の中身ではないので、次のリリースには載せない。抜けた項目は、`CHANGELOG.md` の該当する版の節に足すPRと、GitHub Releaseの本文の修正で補う。公開した版の番号は変えない。

`.github/release-please/` を変えたら、そこで `npm ci --ignore-scripts && npm test` を流す。`Test release notes` のワークフローも、PRで同じ試験を流す。

### macOS CI runner の課金と一律失敗の切り分け

GitHub Actions の macOS runner は、分単価が Linux runner の約 10 倍である。CSW は署名・公証つき DMG のビルドに macOS runner を使うため、CI 実行時間がそのまま費用に直結する。

- **一律失敗はまず課金を疑う**: 全ジョブが例外なく数秒で failure になる場合、コードの誤りやマージ順を疑う前に、まず利用枠 (spending limit) の枯渇を疑う。ジョブが起動直後に一斉に落ちるのは、コンパイルやテストの失敗ではなく、実行そのものが課金上の理由で拒否されている兆候であることが多い。ログにコンパイル出力が全く出ていないかを確認する。
- **CI コスト削減の定石** (ワークフロー / branch protection を触るときに適用する):
  - `concurrency` に `cancel-in-progress: true` を設定し、同一ブランチへの連続 push で古い実行を止める。
  - ビルドキャッシュ (`Swatinem/rust-cache` 等) を効かせ、依存の再ビルドを避ける。
  - 重い macOS ジョブは `on: pull_request` のみに限定し、push ごとの二重実行を避ける。
  - branch protection の "Require branches to be up to date before merging" (strict) は基本 `false` にする。strict を `true` にして多数の PR を逐次マージすると、rebase のたびに全チェックが再実行され、macOS の分を焼き続ける。逐次マージが必要な事情がない限り strict にしない。

