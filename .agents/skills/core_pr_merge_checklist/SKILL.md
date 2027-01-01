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
> **CI が green になったら、確認を取らず自律的にマージする** (ユーザー standing rule)。意味のない確認で止まらない。
> マージコミット (`--merge`) でマージし、squashとrebaseは使わない。squashはブランチのコミットを1つにつぶすので、途中の変更の理由、直した順番、試して採らなかった方法が、mainの `git log` から辿れなくなる。PRごとに1件で読むときは `git log --first-parent`、PRの全体を戻すときは `git revert -m 1 <マージコミット>` を使う。

1. worktree で head ブランチを checkout する
2. `git merge origin/main --no-edit` で最新 main を取り込む
3. マージ後の diff を再レビューし、**想定外の大量削除 / コンフリクト解決ミスが無いか**確認する
4. 途中のコミットに、release-pleaseが読む型が混ざっていないかを確かめる。次のコマンドが何も出力しなければよい。出力があれば、末尾の「release-pleaseが読むコミット」節の対処に従う。pushした後は件名を直せないので、ブランチを最初にpushする前にも流す

   ```bash
   git log --no-merges --format='%h %s%n%b' origin/main..HEAD | grep -nE '^([0-9a-f]{7,} )?(feat|fix|perf|revert)(\(.*\))?!?:|^[0-9a-f]{7,} [^ ]+!:|^BREAKING CHANGE:|BREAKING-CHANGE:|^Release-As:'
   ```

5. `git push`
6. CI が全ジョブ green になるまで待つ (`gh pr checks <num>` を監視。green を待たずにマージしない)
7. PRの説明文を、release-pleaseが正しく読めるかを確かめる。読めないと、そのPRの変更がCHANGELOGとリリースPRから抜ける。型が `docs` のPRでも、説明文の行が別の変更として読まれることがあるので、全部のPRで流す。次のコマンドが行を出力したら、その行を書き直す。`BREAKING CHANGE:` の行は、破壊的変更の説明として書いたものなら残してよい。避ける書き方は、末尾の「release-pleaseが読むコミット」節に書いてある

   ```bash
   gh pr view <PR番号> --json body --jq .body | tr -d '\r' | grep -nE '^[^[:space:]()]+\([^()]*(\(|$)|^(feat|fix|perf|revert)(\(.*\))?!?:|^BREAKING CHANGE:|BREAKING-CHANGE:|^Release-As:'
   ```

8. PRのタイトルと説明文を、マージコミットの件名と本文にしてマージする

   ```bash
   gh pr view <PR番号> --json body --jq .body | gh pr merge <PR番号> --merge --subject "<PRのタイトル> (#<PR番号>)" --body-file -
   ```

   - **`--admin` / `--no-verify` は使わない** (保護・検証をバイパスしない)
   - **`--delete-branch` は付けない**
9. マージ後、primary checkout で `git pull origin main` してローカル main を同期する
10. 作業 worktree を `git worktree remove` で片付ける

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

`fix:` / `feat:` / 破壊的変更が main に入ると、release-please が `chore(main): release X.Y.Z` という PR を自動起票する。これは版更新 (`Cargo.toml` / `crates/desktop/tauri.conf.json` / `.release-please-manifest.json`) と`CHANGELOG.md`を生成する。担当エージェントが対象版の英語ファイルを追加し、**アプリのコードは含めない** (機能は各 `feat`/`fix` PR で CI 済み)。

> [!IMPORTANT]
> **リリースも確認を取らず自律的に行う。** ただし公開・巻き戻し困難な操作なので、実行前に必ず正しさを検証する (下記「リリース前の正しさ検証」)。検証を飛ばして機械的に進めることはしない。

### リリース前の正しさ検証 (実行前に必ず検証)

release PR をマージする前に以下を必ず検証する。「ジョブが green だった」だけでは正しさの証明にならない。

- [ ] release PR の版更新 (`Cargo.toml` / `tauri.conf.json` / `.release-please-manifest.json`) と `CHANGELOG.md` が、対象コミットを正しく反映しているか。
- [ ] `CHANGELOG.md` に、同じ変更が二重に載っていないか、`feat` か `fix` のPRが抜けていないか。前のリリースの後にマージしたPRは `git log --first-parent --format='%h %s' v<前の版>..origin/main` で一覧にして照らす。
- [ ] 版の semver 昇格が妥当か (`feat` → minor, `fix` → patch, 破壊的変更 → major)。
- [ ] release PR が直近の main の内容を取り込んでいるか (`release.yml` の実行成功・PR の `updatedAt` を確認)。

これらを満たさない疑義が見つかったら、その場でマージを止めて原因を確認する。それ以外の通常経路では確認を挟まない。

### なぜ通常マージが BLOCKED になるか

このリリース PR は GitHub の bot (`GITHUB_TOKEN`) が作るため、GitHub のループ防止で `pull_request` ワークフローが発火しない。結果、必須チェック (Build / Test / Lint / Secret scan) が一つも付かず、`mergeStateStatus` が `BLOCKED` になる (`mergeable` は `MERGEABLE` のまま)。

### 正しい手順 (`--admin` を使わない)

`main` の branch protection は `enforce_admins:false` なので `--admin` で押し込むことは可能だが、**使わない** (standing rule、auto モードの classifier もブロックする)。代わりに必須チェックを実際に走らせてから通常マージする:

1. `git fetch origin release-please--branches--main`
2. worktreeを切り、releaseブランチ (`release-please--branches--main`) に対象版の英語ファイルを追加してpushする。下の「リリースノートの日英併記」の形式を守り、manifestとCHANGELOGの版に合わせる。この実ユーザーのpushで必須チェックも発火する。
   (CI ワークフローは `on: pull_request` で paths フィルタが無いため、実ユーザーの push が `synchronize` で必須チェックを発火させる。取りこぼした CHANGELOG エントリがあればこの commit で追記してもよい。)
3. `gh pr checks <PR番号>` で 4 チェックが全 green・`mergeStateStatus` が `CLEAN` になるのを待つ。
4. `gh pr merge <PR番号> --merge` (**`--admin` なし**、`--subject "chore(main): release X.Y.Z (#<PR番号>)"` でメッセージを明示)。
5. マージ後の後始末 (worktree/branch 撤去、primary で `git pull origin main`)。

### マージ後のリリースビルド監視

マージすると `Release Please` (`release.yml`, `on: push main`) が走り、`release-please` ジョブが tag `vX.Y.Z` と GitHub Release を作成し、続けて `build-mac-dmg` (署名・公証つき universal DMG) と `publish-csw` (署名・公証つき `csw` バイナリ添付) が走る。

- [ ] `gh run view <id>` で全ジョブ green を確認する。
- [ ] `gh release view vX.Y.Z` で Release が draft/prerelease でなく、`*_universal.dmg` と `csw` が添付されていることを確認する。
- [ ] 署名・公証やアセット添付が落ちたら green になるまでデバッグする (成功を仮定しない)。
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

release-pleaseがコミットのメッセージを読むときの注意は、末尾の「release-pleaseが読むコミット」節を参照。自律マージの背景は個人メモリ `autonomous-merge-after-ci` も参照。


## 追記: 自律マージ・release-please・CI 課金

このセクションは、上記の手順を運用する際に踏み外しやすい 2 点 (release-pleaseが読むコミットの書き方 / macOS CI の課金事故) を規則として補う。マージ実行そのものの手順は「マージ実行手順 (自律)」節、release PR の扱いは「リリース PR (release-please) のマージ」節を一次情報とする。

### release-pleaseが読むコミット

release-pleaseは、前のリリースのコミットより新しい `main` のコミットを全部読み、メッセージをConventional Commitsとして解釈して、版とCHANGELOGを決める。マージコミットも途中のコミットも、同じように読む。公式のREADMEはsquashを勧めているが、このリポジトリは途中のコミットを残すので、読ませる型をPRのタイトルにだけ付けて、版とCHANGELOGを正しく保つ。次の動作は、`release.yml` が使うrelease-please 17.6.0のソースと、そのコードにメッセージを渡した結果で確かめた。

| `main` に入るメッセージ | リリースPRの結果 |
|---|---|
| マージコミットが `fix(core):`、途中は `core:` と `test:` | patch。CHANGELOGに1件 |
| マージコミットも途中も `fix(core):` | patch。CHANGELOGに同じ変更が2件 |
| マージコミットが `fix(core):`、途中に `feat(core):` | minorに上がり、途中の変更も載る |
| マージコミットが `docs:`、途中に `fix:` | 文書だけのPRでリリースPRが出る |
| 途中に `refactor(core)!:` か `BREAKING CHANGE:` | majorに上がる |
| マージコミットが `fix(core):` で、本文を解釈できない | そのPRは無かったことになる。ほかに変更が無ければ、リリースPRも出ない |

`v0.24.7` のCHANGELOGには、1つのPRの変更が3件載っている。マージコミットと、途中の2つの `fix(core):` が、どれも読まれたためである。

**途中のコミットの件名**: `core_commit_standard` の1.2に従う。「マージ実行手順」のコマンドに出力があったら、次のように対処する。

- まだpushしていないコミットは、件名を直す
- push済みのコミットは書き換えない。混ざった型が全部PRのタイトルの型と同じで、`!`、`BREAKING CHANGE:`、`Release-As:` がどのコミットにも無いなら、マージコミットの件名を `--subject "Merge pull request #<PR番号> from <ブランチ>"` にして、途中のコミットだけを読ませる。この形の件名は、release-pleaseが解釈できずに飛ばす。ただし、最後のリリースより前に作ったコミットは読まれないので、リリースPRのCHANGELOGに載ったかを確かめる
- それ以外のときは、そのPRはマージしない。件名を直したコミットで新しいブランチを作り、PRを出し直す

**マージコミットの本文** (PRの説明文): 本文の中に解釈できない行が1つでもあると、件名の `fix:` も読まれない。

- 行の先頭から空白を挟まずに続く語の直後に半角の丸括弧を書くときは、同じ行で閉じ、入れ子にしない。日本語の文は空白で区切られないので、文の途中の括弧も当てはまる。`判定(既定(共有))を直す` と、`判定(既定と` で改行する書き方は、どちらも読み落とされる。見出しと箇条書きの行、バッククォート、引用符、コードブロック、`$(...)` があるだけでは読み落とされない
- 行の先頭を `fix(cli):` のような型で始めない。別の変更としてCHANGELOGに載る。箇条書きの中なら載らない
- 破壊的変更ではないのに `BREAKING CHANGE:` で始まる行を書かない。「無い」と書いてもmajorに上がる

**マージの方法の注意**

- 件名は、必ず `--subject` で渡す。GitHubの既定の件名が `Merge pull request #<PR番号> from <ブランチ>` のときに件名を渡さないと、`feat!:` のように `!` の付いたタイトルが読まれず、リリースPRが出ない
- PRの説明文の `BEGIN_COMMIT_OVERRIDE` は使わない。マージコミットでは、PRの全部のコミットが上書きの対象になり、同じ変更がコミットの数だけ載る

**検証**: マージの後は、release-pleaseのワークフローが作ったリリースPRを見て、PRの変更がCHANGELOGに1件だけ載っているかを確かめる。

**復旧**: 読み落とされていたら、正しく読めるタイトルと説明文の `fix:` のPRを1本足してリリースPRを起票させ、取りこぼした変更を `CHANGELOG.md` に手で追記する。`main` のコミットは書き換えない。

### macOS CI runner の課金と一律失敗の切り分け

GitHub Actions の macOS runner は、分単価が Linux runner の約 10 倍である。CSW は署名・公証つき DMG のビルドに macOS runner を使うため、CI 実行時間がそのまま費用に直結する。

- **一律失敗はまず課金を疑う**: 全ジョブが例外なく数秒で failure になる場合、コードの誤りやマージ順を疑う前に、まず利用枠 (spending limit) の枯渇を疑う。ジョブが起動直後に一斉に落ちるのは、コンパイルやテストの失敗ではなく、実行そのものが課金上の理由で拒否されている兆候であることが多い。ログにコンパイル出力が全く出ていないかを確認する。
- **CI コスト削減の定石** (ワークフロー / branch protection を触るときに適用する):
  - `concurrency` に `cancel-in-progress: true` を設定し、同一ブランチへの連続 push で古い実行を止める。
  - ビルドキャッシュ (`Swatinem/rust-cache` 等) を効かせ、依存の再ビルドを避ける。
  - 重い macOS ジョブは `on: pull_request` のみに限定し、push ごとの二重実行を避ける。
  - branch protection の "Require branches to be up to date before merging" (strict) は基本 `false` にする。strict を `true` にして多数の PR を逐次マージすると、rebase のたびに全チェックが再実行され、macOS の分を焼き続ける。逐次マージが必要な事情がない限り strict にしない。

