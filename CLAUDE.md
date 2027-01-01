# CLAUDE.md

このファイルは Claude Code がセッション開始時に自動ロードする、本リポジトリの **一次正典** です。プロジェクトの規約・運用ルールはすべて本ファイルに集約します（旧 `.agents/AGENTS.md` の内容を取り込み済み。AGENTS.md は本ファイルへの薄いポインタに縮約しています）。横断ルールはマシン全体のグローバル `~/.claude/CLAUDE.md` を、デザイン等の具体手順は `.agents/skills/<name>/SKILL.md` を一次情報とします。

## 0. Skill-First Gate（最優先・例外なし）

デザイン/視覚やドメイン作業に着手する前に、**同じターン内・編集の前に**、(1) 該当する `.agents/skills/<name>/SKILL.md` を `Read` し、(2)「どのスキルのどのルールをこの変更に当てるか」を 1 行で明示してから編集する。

- **対象**: アプリ UI・CSS・レイアウト・余白・配色・タイポグラフィ・アイコン・コピー/マイクロコピー・LP・スクリーンショットなど、デザイン/視覚に関わるすべて。加えて各ドメイン作業（Rust 実装・Tauri・バグ修正・仕様変更・コミット・PR レビュー・整合性監査・日本語タイポ等）は下の Skill トリガーテーブルに従う。
- **「小さい/自明だから」は免除理由にならない**。フッターの寄せ・スウォッチの形・選択ハイライト・左バー——まさにこの「小さい変更」を雰囲気でやって繰り返し外している。サイズや明白さに関係なくゲートを通す。変えてよいのは、スキルを読む量だけである。数語の文言、リンクの有無、色か余白の値1つのような小さい変更では、スキルの本文がコンテキストに残っていればそれを当て、残っていなければ、そのスキルの出荷前チェックの節だけを`Read`して、変更した行に当てる。出荷前チェックの節が無いスキルは全文を読む。部品の枠・面・区切り・並びを変える変更と、ページや節を作るか書き直す変更は、小さい変更に含めず、全文を読む。小さい変更でも、出荷前チェックと、スクリーンショットなどの伝播先の確認は省かない。本書のほかの箇所にある「スキルを`Read`する」も、小さい変更ではこの量でよい。
- **自己捕捉**: スキルを引かずに着手してしまったと気づいたら、即停止・違反を自己申告し、スキルを Read して引用したルールでやり直す。ユーザーに指摘される前に自分で直す。
- **選び方**: 日本語の UI/LP/見出しは `japanese-typography-qa`、フロント/LP デザインは `design-taste-frontend` / `high-end-visual-design` / `minimalist-ui` 等。用途別の選び方はグローバル `~/.claude/CLAUDE.md` と各スキルの説明を参照。
- **強制の仕組み（意志力に頼らない）**: `.claude/settings.json` の PreToolUse フック `.claude/hooks/skill-first-reminder.sh` が、`website/`・`docs/`・`README`・`crates/desktop/ui/`・`*.html/*.css/*.md` を Edit/Write する直前に、本ゲート（該当スキルを読む）と全サーフェス伝播（`propagate-changes-to-all-surfaces`）・変更後の `/audit-consistency`・スクショ再生成（`scripts/appshot`）を自動リマインドする。フックはツールの入力を標準入力のJSONから読み、`.github/scripts/test_skill_first_reminder.py`が注意を出す例と出さない例を確かめる。フックの注意が出たら従う。指摘される前に自分でゲートを通す。
- **ソフトなリマインダは willpower 依存で漏れる（v0.23.0 の実例）**: 上のフックが注意を出しても、長い実装セッションの後半で無視されうる。v0.23.0では、`crates/desktop/ui` のボタン文言を変えたのに、出荷スクショを再生成しないまま進めた。当時のフックは、Claude Codeが渡さない環境変数からファイルのパスを読む書き方で、注意そのものが出ていなかった可能性もある。加えて、使い捨ての headless キャプチャで描画を確かめただけで「GUI 検証済み」と取り違えない。出荷される `website/assets` のスクショを実際に再生成することが検証であり、別物の一時キャプチャはその代わりにならない。だから機械で止めるハードなゲートを併用する: `crates/desktop/ui/{index.html,main.js,style.css}` を変えた PR が `website/assets/*.png` を更新していないと CI ワークフロー `Verify screenshots`（`.github/workflows/verify-screenshots.yml`）が落ちる。純粋に非視覚の UI 変更のときだけ、コミットメッセージに `Skip-appshot: <理由>` 行を足して明示的に外す（このゲート自体を無効化して回避しない）。
- **スキルを読んだら、まず「このタスクに効く出荷前チェックと伝播先」を明示タスクに落とす（着手前・毎回）**: 失敗の型は、最初にスキル/ルールを見ても、作業に没頭したり追加のサブ作業が出た後半で適用を忘れること（matsumotory 2026-07-09「作業に夢中になったり追加作業が出た時に見忘れる。スキルを見た時にまず計画を書くのがいい」）。対策として、該当スキルを Read した直後に、そのスキルの出荷前チェックリストとこの変更の伝播先（アプリ UI・トレイ・docs ja/en・LP ja/en・スクショ・OG 等）を `TaskCreate` か書き出した計画に列挙し、完了報告の前に 1 項目ずつ実測で消し込む。記憶や「さっき読んだ」に頼らない。**作業中に増えたサブ作業にも同じチェックを再適用する**。上のハードなゲートは最後の砦、この計画化は作業中の予防で、両方を併用する。

## プロジェクト概要

Claude Desktop Switcher (CSW) は、Claude Desktop アプリ (GUI) と Claude Code (CLI) のプロファイル (データディレクトリ + macOS Keychain) を安全に隔離・共有する Rust + Tauri v2 製の macOS アプリ。

- `crates/core` (`csw-core`): ビジネスロジック (OS パス抽象化・Keychain 操作・プロファイル/シンボリックリンク管理)
- `crates/cli` (`csw`): clap ベースの CLI
- `crates/desktop` (`csw-desktop`): Tauri v2 GUI (システムトレイ常駐)

正典ドキュメント: [docs/SPECIFICATION.md](docs/SPECIFICATION.md) / [docs/USER_GUIDE.md](docs/USER_GUIDE.md) / [docs/USER_GUIDE_EN.md](docs/USER_GUIDE_EN.md)。LP は `website/`。

## ビルド・テスト・検証コマンド

```bash
cargo build --workspace            # 全クレートビルド
cargo test --workspace             # テスト (core はテスト時 MockKeychainProvider を使用)
cargo clippy --workspace --all-targets -- -D warnings   # lint
cargo fmt --all                    # フォーマット
```

GUI の実機確認は `cargo tauri dev` (要 `cargo install tauri-cli`)。デスクトップ署名/公証/DMG は GitHub Actions の `Release Please` ワークフローが担う。リリースの実施手順 (release-please の release PR を `--admin` を使わずマージし、署名・公証つき DMG と `csw` の公開まで監視する正規手順) は [.agents/skills/core_pr_merge_checklist/SKILL.md](.agents/skills/core_pr_merge_checklist/SKILL.md) の「リリース PR (release-please) のマージ」節を参照する。リリースは同節の「リリース前の正しさ検証」を通した上で、確認を取らず自律的に行う。

### リリース完了の確認

リリースに着手する前に、上記チェックリストの「リリース PR (release-please) のマージ」節を最後まで読み、公開後の確認も作業計画に含めます。CI成功や配布物の公開だけで完了とは報告しません。

- **英語の変更内容は公開前に保存します。** 担当エージェントは対象版の変更を英語でまとめ、`.github/release-notes/vX.Y.Z.en.md`をリリースPRに含めます。先頭は`# vX.Y.Z`、続いて`## Changes (English)`と空でない変更説明を書きます。PRの検査と公開前の検査が、manifestの版に対応するファイルを必須にします。配布物説明の`## English`は変更内容の代わりにはなりません。
- **本文への反映はCIが行います。** `release.yml`の最後のジョブが、保存した英語・日本語の変更内容・添付ファイルの説明を組み立て、公開した本文を読み直して検証します。通常のリリースでは追加のワークフロー起動は不要です。公開済みの版を直す場合も、対象版の英語ファイルをPR経由でmainへ入れると、その版の既存リリース本文だけが更新されます。担当エージェントはrunの成功と公開本文を確認します。
- **配布物の検証は既存チェックリストどおり行います。** CI内の署名・公証検証ログと、公開済みDMG・`csw`をダウンロードしてMacで行う独立した検証を区別して記録します。CIログだけで実機検証済みとは報告しません。
- **実行できない工程は未完として残します。** 必要なツール・権限・実行環境が足りない場合は、完了した工程、未実施の工程、具体的な阻害要因を報告します。利用可能な承認済みの経路を確認し、ユーザーへの作業の引き渡しを既定の対応にはしません。再開できたら、承認済みの同じ対象・範囲の工程は許可を聞き直さず進めます。新たな権限や操作範囲が必要なら、その部分だけ確認します。

LP (`website/`) のプレビューは Claude の launch 機能で `.claude/launch.json` の `lp` を起動する (preview_start で `website/` を `python3 -m http.server` 配信、EN は `/`、日本語は `/ja/`)。`website/` をルートに配信しないと相対パス (`../style.css` 等) が解決しないので、単体 HTML を file:// で開くのではなくこの設定で見る。

**LP (GitHub Pages) の公開は恒久許可済み**: `website/` の変更が `main` に入ると、`pages.yml` が自動で公開する。公開の確認は取らない。まだリリースしていない新しい機能の紹介文は、実装のPRに入れず、別のPRにして、リリースの公開を確かめてからマージする。実装と一緒に入れると、配布していない機能を使えると読める文が公開されるためである。画面の画像は、先に公開されてよい。`crates/desktop/ui` を変えるPRは、`Verify screenshots` の検査が同じPRでの撮り直しを求めるので、次のリリースまで待てないためである。ラベルや用語を変えるときのLPの文は、画像と食い違わないように、実装と同じPRで直す。マージ後は、`pages.yml` の run が success になるまで監視する。変更なしでもう一度公開するときだけ、`gh workflow run pages.yml` を実行する。公開後はライブサイト (`curl` 等) で反映を実地確認する (GitHub Pages / ブラウザキャッシュがあるため「デプロイ成功」だけで済ませない)。この恒久許可は CSW の LP に限る。

## Skill トリガーテーブル

以下の条件に合致したら、該当する `.agents/skills/<name>/SKILL.md` を `Read` で読み、その手順に従う。`/bugfix` `/spec-first` `/audit-consistency` はスラッシュコマンドからも起動できる (`.claude/commands/`)。

| 発動条件 | スキル |
|---|---|
| 派生サブタスク (spawn_task / Agent 委譲 / 別 PR 化 / CI 待ち中の並行作業 / 割り込み) を始めるとき | `core_worktree_for_derived_tasks` |
| 新規実装・大幅修正の着手前、セッション開始/終了時 (Plan を `docs/proposals/` でバトンパス) | `core_session_handoff` |
| 日本語 UI / LP / ドキュメントのコピー・フォントサイズ・折り返し・行間・見出しスケールに触れるとき | `japanese-typography-qa` |
| 「完了/PASS」と報告する前・PR 提出前・リファクタ/名称変更後 (検証順序とエビデンス強制) | `core_qa_process` |
| PRをマージする / マージ可否を判断するとき / リリースに着手・再開・完了報告するとき | `core_pr_merge_checklist` |
| CI (GitHub Actions) が 10 分以上ハングしている疑いのとき | `core_ci_hang_recovery` |
| 複数 crate / 複数ファイルにまたがる作業を役割分担で進めるとき | `core_agent_roles` |
| 多段の調査・実装・検証を並列化したいとき (Workflow / サブエージェント) | `core_ai_workflow` |
| バグ修正に着手するとき (RED テストファースト) | `core_bug_fix_protocol` (`/bugfix`) |
| 新機能・仕様変更に着手するとき (仕様合意→RED→GREEN) | `core_spec_first_development` (`/spec-first`) |
| git commit する直前 | `core_commit_standard` |
| PR 完成時のレビューサイクル | `core_pr_review_cycle` |
| リリース前、または LP / docs / 実装を変えた後の整合性点検 (用語・アーキ・CLI 表面・機能主張・ja-en・トーン) | `docs_impl_consistency_audit` (`/audit-consistency`) |
| 用語・UI・コピーを変えたとき (全サーフェス ja/en・スクショ・OG へ伝播し、旧表現を全リポ grep で残存ゼロ確認) | `propagate-changes-to-all-surfaces` |
| アプリ UI / LP / docs のラベル・モード名・説明文・マイクロコピーを作る/変えるとき (ユーザー向け語彙・記号規律) | `csw_product_canon` |

## Claude Code セッションでの運用

- **このリポジトリのスキルは `.agents/skills/<name>/SKILL.md` に置かれている。** バグ修正は `/bugfix`、仕様ファースト開発は `/spec-first`、整合性監査は `/audit-consistency` のスラッシュコマンドから起動できる (`.claude/commands/`)。スキル本体を読む必要があるときは Read で開く。
- **作業前の必読 (Pre-work Skill Checks)**: タスク着手前に本 `CLAUDE.md` と、関連する `.agents/skills/*/SKILL.md` を Read で確認する。これを怠って編集・コマンド実行に進むのは重大な失敗。
- **ブランチ戦略**: `main` への直接 push は禁止。`feat/*` `fix/*` `docs/*` `refactor/*` のトピックブランチで作業し、CI (Test ワークフロー) が緑になってから PR 経由でマージする。
- **コミット規約**: [.agents/skills/core_commit_standard/SKILL.md](.agents/skills/core_commit_standard/SKILL.md) に従う (Conventional Commits、subject/body は日本語)。
- **コミットとPRは、行ったことの記録として重ねる**：途中のコミットは、後から整理しない。整理すると、試した方法、間違えた箇所、直した順番が`git log`から読めなくなる。
  - コミットした後は、pushの前でも、amend・rebase・resetで書き換えたり、まとめ直したりしない。force-pushもしない。直しは次のコミットで足し、`main`は`git merge origin/main --no-edit`で取り込む。
  - 途中のコミットを1つにつぶすsquashマージは使わない。マージの手順は`core_pr_merge_checklist`に従う。
  - 1つのPRには、1つの目的の変更だけを入れる。目的は、だれの何がどう変わるかを、1文で書けるものにする。残りの変更が無くても動き、それだけで役に立つ変更は、同じ画面の変更でも、同じ点検で見つけた問題でも、別のPRにする。改善も1つずつ別のPRにし、見込んだ効果と、実際に動かした結果を本文に書く。コードと、それを確かめるテストと、それを説明する文書は、同じPRに入れる。片方だけでは動かない変更と、そのPRが起こした不具合の直しも、同じPRに入れる。行数では決めず、PRの本数を目標にしない。レビューでは、最初に、目的が1つかを確かめる。コミットは、1つの理由ごとに分け、動いた時点と、試して失敗した時点で、そのつど作る。
  - まだリリースしていない新しい機能のLPの紹介文は、機能を説明する文書でも、実装のPRに入れない。「LP (GitHub Pages) の公開は恒久許可済み」の項目に従う。
  - 改善は、1つずつコミットとPRに分け、見込んだ効果を本文に書く。動かして確かめられる改善は、実際に動かして何がどう変わったか（OSとアーキテクチャ、版、操作、変える前と後の値）も書く。動かして確かめられないものは、確かめていないことを書く。見込みと違った結果も残す。いくつもの改善をまとめると、どれが効いたかを後から確かめられない。
  - 試して採らなかった方法、途中の失敗、その直し方も、理由と一緒にコミットの本文に残す。
  - 公開できないものが入ったときの例外は、7章の4に従い、相談してから対処する。

## コーディング規約・制約 (Coding Standards & Constraints)

1. **Multi-language Sync**: `website/ja/index.html` に構造・レイアウト変更を加えたら、必ず同時に `website/index.html`（およびその逆）へ同じ変更を当てる。ローカライズ版を構造的に乖離させない。docs/LP が日英対応を謳うなら、アプリ本体 (`crates/desktop/ui`) も実際に日英対応させる。スクリーンショットだけ英訳した「見た目だけの対応」にしない。
   - **日英対応の線引き（ユーザー向けか、開発者向けか）**: 日英対応は「ユーザーが読むために作っているもの」に課す。判断基準は「その文面を主に読むのは利用者か、自分たち開発者か」。ユーザー向け（両言語必須）= アプリ UI・トレイ、LP、`docs/USER_GUIDE`・`docs/PRIVACY`、**GitHub Release のノート本文（利用者がダウンロード時に読む変更内容）**、OG 画像、スクリーンショット。開発者が主に使うもの（日本語のままでよい）= git のコミット subject/body、`CHANGELOG.md`（コミットから生成される開発者向けの履歴）、PR タイトル・説明、`.agents/`・proposal・コードコメント。翻訳を開発者向けの面（コミット等）へ混ぜない。
   - **リリースノートの日英化**: コミットは日本語のままなので、CHANGELOG 由来の GitHub Release 本文の「変更内容（What's changed）」は既定では日本語だけになる。リリース時に英語の変更内容を Release 本文へ併記する（配布物説明の `RELEASE-README` は既に日英）。手順とガードは [.agents/skills/core_pr_merge_checklist/SKILL.md](.agents/skills/core_pr_merge_checklist/SKILL.md) の「リリース PR (release-please) のマージ」節に従う。
   - **アプリ本体 (`crates/desktop/ui`) の i18n 実装原則**: (1) `navigator.language` でロケール判定し、`?lang=ja|en` のクエリ上書き（スクリーンショット生成等の決定的テスト用）を許容する。(2) ユーザー可視文字列は日英の対訳を `data-en` 属性で埋め込み、静的な要素はロード時に全置換、アプリが後から構築する動的な要素は `MutationObserver` で描画後に翻訳する。(3) **ユーザーデータ（環境名・パス・コマンド例の実値）は翻訳対象から除外する**。全文一致の辞書処理に通すと、ユーザーが付けた環境名などを勝手に英訳してしまう。除外対象は専用のセレクタ/属性で明示し、既定名など翻訳してよい文字列だけを対訳関数に通す。(4) **WebView を経由しないネイティブ表示（トレイメニュー等）には WebView の辞書が届かない**。Rust 側でシステムロケール（`sys-locale`）を同じ規則（`ja` 始まりのみ日本語、それ以外は英語）で判定して出し分け、英語ラベルは WebView の EN 辞書と同じ確定語彙を使う。(5) **実行時に連結して作る文字列（`aria-label` 等）は全文一致辞書に当たらない**。動的連結が要る文言は構築時に `T(ja, en)` で言語別に組み立てる。
   - 相手言語のレイアウトは実測で検証する。英語は日本語より文量・語幅が変わり、日本語向けに詰めた固定幅レイアウトを溢れさせることがある。着手前に該当デザインスキル（`minimalist-ui` / `japanese-typography-qa`）を読み、ヘッドレスブラウザの実寸で日英両方のはみ出しがないか確認する。
   - **スクリーンショットは各ロケールの実アプリから生成する** (`scripts/appshot` で `?lang=ja|en` を指定し実アプリを撮影)。翻訳加工した偽スクリーンショットを作らない。
2. **Repository Architecture（関心の構造的分離）**:
   - `website/` または `public/`: 公開向け Web ファイル専用。
   - `docs/`: 人間が読む Markdown ドキュメント専用 (例: `USER_GUIDE.md`)。
   - `.agents/`: AI エージェントの設定・スキル・タスク・仕様専用。
   - 公開 Web アセット (LP) と内部ドキュメント・エージェントファイルを決して混同しない。
3. **Asset Generation**: アプリのスクリーンショットは上記の通り実アプリから各ロケールで撮影する（本項の対象外）。OG 画像等、スクリーンショット以外の画像内テキストを翻訳するときは生成 AI を使わず、元の視覚デザインを変えてしまうことを禁止する。ピクセル等価の翻訳が要るときは正確なプログラム処理 (例: Python + Pillow) を使う。
4. **CI/CD Feedback Loops**: commit 後は必ず GitHub Actions を監視する。ワークフローが落ちたら緑になるまでデバッグして push する。成功を仮定しない。
5. **hidden 属性は author CSS の display に負ける**: `display: flex` 等を指定した要素を `hidden` 属性で表示制御するときは、必ず `.クラス[hidden] { display: none; }` を併記して再表明する（`.view[hidden]` パターン）。UA スタイルの `[hidden]` は author の display 指定より弱く、属性だけでは隠れない。あわせて表示制御の検証は `hidden` プロパティの値でなく computed display と実寸（getBoundingClientRect）で行い、**「何も操作しない素の既定状態」を必ず実描画で 1 枚確認**する（v0.16.0 で DMG 案内バナーが常時表示のまま出荷された再発防止。発見経路はスクショ再生成への写り込みだった。派生物の再生成は既定状態の検証機会でもある）。

## 5. フィードバックの教訓化 (Feedback Memory Protocol / Self-Correction Mandate)

受けた指摘や要望は、まず、その場の作業に反映する。ずっと守る決まりにして、本 `CLAUDE.md`、`.agents/skills/*.md`、メモリに書くのは、**文案を見せ、採用が決まったときだけ**にする。その時だけの要望が、ずっと守る決まりとして残るのを防ぐためである。「今後」「ルールにして」と明示された要望は、そのまま書く。場所や設定のような、事実の記録には適用しない。マシンをまたぐ決まりは、グローバルの決まりの文書に書く。

- **Reply Language**: ユーザーへの応答（進捗報告・完了報告・質問・確認）は日本語で書く。ユーザーが英語で話しかけない限り英語に切り替えない。コード・識別子・コマンド・エラー文はそのままでよい。長いセッションの後半や自動再開後の報告で英語に流れた実例 (2026-09-30 の 0.24.1 リリース報告) があるので、送信前に応答の言語を確かめる。
- **Decision Requests Carry a Recommendation**: ユーザーに判断を求めるとき（報告の「決めてほしいこと」、`AskUserQuestion`、PRの論点）は、選択肢を並べるだけで終えない。推奨を1つ挙げ、理由（根拠にした規則・調査・変更のコスト）を添える。`AskUserQuestion`では推奨を先頭に置き「(Recommended)」を付ける。推奨を決めるのに調査が要るなら、調べてから聞く（Survey-First）。推奨のない「どちらにしますか」は判断の丸投げになる（2026-10-02 matsumotory指摘「決めてほしいことに推奨がない」）。
- **Tone & Copywriting**: 主観的・誇張的な形容詞 ("perfect", "seamless", "smart") を使わない。仕組みを客観的に記述する。ユーザー可視テキスト・ドキュメント・ユーザーへの応答に、装飾やステータス目的の絵文字（チェックマーク・旗・🟢/🎨/🇺🇸/🇯🇵 等のアイコン）を、明示要求がない限り **絶対に** 使わない。プロフェッショナルで清潔なコミュニケーションを保つ。
- **Survey-First**: プロダクトのポジショニングを再定義する前に、必ず Web/公開ソフトウェアの徹底サーベイを行う。
- **Pre-work Skill Checks**: 提案・実装・実行の前に、本 `CLAUDE.md` と関連スキルファイルを `Read`（場所特定に `Grep`/`Glob`）で必ず確認する。確認せず編集・実行に進むのは重大な失敗。
- **Branch Strategy Enforcement**: いかなる場合も `main` へ直接 push しない。軽微なドキュメント・テスト・ホットフィックスでも例外なし。専用トピックブランチ (`feat/*`, `fix/*`, `docs/*`) で作業し、CI が全て通ってから PR でのみマージする。
- **Anti-Slop Design**: `high-end-visual-design` / `design-taste-frontend` スキルを厳守。デフォルトの「AI テンプレ」見た目は禁止。
- **Anti-Slop Images**: 雑な「AI フローチャート」、無意味な文字の偽ダッシュボード、光るオーブ図を生成しない。フィーチャーグラフィックは超ミニマル・構造的に正確・角丸の不揃いなし。図が要るなら、生成フローチャート風スロップより、シンプルな抽象幾何やクリーンな UI クロップを優先。
- **Anti-Slop Typography (Japanese)**: 注記・免責・補足に `※`（米印）や `*`（アスタリスク）を使わない。これは旧来の企業 Web のアンチパターンで、プレミアム感を即座に損なう。従属情報は視覚階層（フォントサイズ・色・不透明度・レイアウト）で表す。あわせて、ユーザー可視コピー（LP / docs / UI / 画像内文字）に em-dash（`—` / `——`）を使わない。多用は「AI が書いた」印象の兆候になる。挿入句は読点「、」・コロン「：」・括弧「（）」・文の分割で表し、英語も em-dash でなくカンマ・コロン・括弧を使う。出荷前に `—`・`※`・`＊` を grep して残存ゼロを確認する。詳細は `csw_product_canon` §8。和文と英数字・コードのあいだにも空白を入れない(「既存のClaude」「v0.24.2以降」。2026-09-30 matsumotory指摘「空白はアンチパターン」)。和文のコロンは全角「：」で前後に空白を置かない(「最終起動：3時間前」。2026-10-02 matsumotory決定)。和文の疑問符と感嘆符も全角「？」「！」にし、前後に空白を置かない(「既存のClaudeから、どう分けますか？」。2026-10-02 matsumotory決定)。規則と例外は`japanese-typography-qa`§5、機械の検査は`.github/scripts/ja_spacing.py`(CIのLintで実行)。
- **User-Centric Copywriting**: 生の技術用語（例: 'Application Support', 'Keychain'）を説明なしにマーケコピーへ出さない。技術機構を明確なユーザー利益に翻訳する（例: 'チャット履歴とログインを分離'）。
- **External Documentation Links**: LP の「ドキュメントを読む」CTA は常に外部の GitHub リポ/docs（例: `https://github.com/matsumotory/claude-desktop-switcher`）を指す。内部アンカー（`#guide`）を使わない。
- **Respect for Software Ecosystem**: 既存の OSS/CLI ツールに対し、貶めたり「不可能」と断じる表現を使わない。差異は事実に基づき、敬意を持って、加点的に述べる。
- **Japanese Localization QA**: タイポグラフィ（line-height・font-size・word-break 等）は `lang="ja"` 専用 CSS を使う。英語最適化のスタイルは日本語グリッドを壊す。ヘッドレスブラウザ（Playwright / CDP）でレイアウトを視覚検証する。詳細は `japanese-typography-qa` スキル。

## 6. コピーのアーキテクチャ的・論理的整合 (Architectural & Logical Consistency, Project Specific)

1. **Accurate Architecture Representation**: CSW は **2 つの別ツール**——`Claude Desktop App`（GUI）と `Claude Code`（CLI）——を管理する。一方が他方の機能であるかのように書かない（例:「デスクトップアプリに組み込まれた CLI」）。両者はバックエンドで統一プロファイルを共有する独立した存在。
2. **Logical Marketing Workflows**: 矛盾するワークフローを書かない。あるツールが端末コマンド（CLI 連携の `eval $(csw env)` 等）を必要とするなら、「設定不要・メニューバーだけで完結」のような包括的主張をしてはならない。マーケコピーはインターフェースの実際の範囲を反映する（例:「Desktop のプロファイルはメニューバーから管理、CLI のプロファイルは端末コマンドで連携」）。
3. **Global Terminology Enforcement**: 主要な用語を変えるとき（例:「コンテキスト」→「プロファイル」）、全ローカライズファイルを横断する正規表現検索で 100% の一貫性を担保する。場当たり的な部分修正は厳禁。

## 7. 運用上の絶対ルール (Operational Mandates, Zero-Tolerance)

1. **Mandatory Skill & Rule Checks**: 解決策を提案・実行する前に、本 `CLAUDE.md` と関連スキルファイル（例 `.agents/skills/design-taste-frontend/SKILL.md`）を必ず Read する。ルール無視は重大な失敗。
2. **No Unnecessary Confirmations**: ユーザーが明確なルール違反・欠陥を指摘したら、修正許可を求めない（「直していいですか？」と聞かない）。即座に修正する。不要な確認はルール未内面化の証拠とみなす。
3. **Self-QA Mandate**: QA 負担をユーザーに押し付けない。変更後は自分でコードをレビューし、テストを走らせ、ツール（Playwright / CDP 等）で修正を検証する。「直したので確認してください」だけの丸投げは厳禁。
4. **Git History Hygiene & Sensitive File Removal**：コミットした履歴は、自分の判断で書き換えない。シークレット・証明書・個人情報・非公開の名前のように、公開できないものが履歴に入ったときだけを例外とし、リポオーナーと相談してから対処する。`git rm`だけでは公開した履歴に残り続けるので、消したことにして済ませない。
   - 気づいたら作業を止め、何の種類の情報がどのコミットに入ったか、push済みかどうかを、中身を伏せてリポオーナーに伝える。公開されるPRやコメントには書かない。本物のシークレットなら、履歴の対処より先に、無効化と再発行を勧める。
   - 書き換える前に、何を守るための書き換えか、どの記録が失われるか、ほかの方法（無効化と再発行など）では足りないかを、リポオーナーと議論する。議論は、公開されるPRやコメントでは行わない。書き換える範囲と方法を示し、許可を得てから、その部分だけを書き換える。許可の前に`git reset`やforce-pushを実行しない。
   - 書き換えた事実と理由は、リポオーナーに伝える。公開されるコミット、PR、コメントには書かない。中身を伏せて書いても、消したものに注目が集まるからである（下の7と同じ理由）。
   - リモートが保護されていて書き換えられないときは、解決したふりをせず、履歴に残っていることをリポオーナーに伝える。
5. **Premature Cleanup Prohibition (Key Management)**: デプロイ用シークレット・秘密鍵・証明書の生成を自動化するとき、下流システム（GitHub Actions CI/CD 等）が消費・検証し終えるまでローカル元ファイルを削除（`rm -rf`）しない。早すぎる削除は、上流エラー時に手動生成のやり直しを強いる。CI が GREEN を返してから一時鍵をローカル削除する。
6. **No AI Artifacts in Git**: 引き継ぎメモ・内部 AI トラッキング文書・AI が生成した一時スクラッチを、プロジェクトの Git リポに **絶対に** コミットしない。ハーネス提供の session-local scratchpad / 一時ディレクトリに留め、リポツリー内には置かない。
7. **No Cross-Project Private Names in the Public Repo**: 本リポは公開リポで、tracked ファイルだけでなく commit メッセージ・git 履歴・PR ページも永続的に公開される。**他プロジェクトの私的名称（非公開リポの開発名・コードネーム・公開前のプロダクト名・サイト名）を、コード・ドキュメント・commit メッセージのどこにも書かない。** 他所からスキル・設定・ルールを移植するときは、出元プロジェクト名・絶対パス（`/Users/...` 等）・コードネームを scrub してから commit する（commit 件名も「migrate from X」ではなく成果物だけを述べる）。公開 push の前に `git grep` と `git log --all` で私的名称・ホームディレクトリの絶対パスの混入がゼロであることを確認する。既に履歴へ入れてしまった場合、削除内容をそのまま diff や commit 件名に書くと、かえって「ここに秘密があった」という記録を新たに公開へ焼き付ける。掃除専用コミットを立てず、対処範囲をリポオーナーに示して判断を仰ぐ。

## 8. 徹底した正直さと秘密情報の適正管理 (Radical Honesty & Proper Secret Management, Absolute Rule)

1. **No Cover-ups or Excuses**: 致命的なミス（シークレット誤設定、ユーザーの秘密鍵削除、誤フラグ適用等）をしたら、隠したり矮小化したり、認めずに回避策へ飛びつかない。何を間違えたかを正確に透明に説明し、アーキテクチャ的に正しい解決法を示す。エラー隠蔽は信頼を破壊する。
2. **Strict Variable Mapping for Secrets**: シークレット（例 `.p8` ファイル）を意味的に誤った環境変数（`APPLE_API_KEY_CONTENT` でなく `APPLE_PASSWORD` 等）にマップしない。ダミー変数や誤フラグでエラーを握り潰すのは厳禁。ツールの公式ドキュメント（例 Tauri の `APPLE_API_ISSUER` / `APPLE_API_KEY` / `APPLE_API_KEY_PATH`）を調べ、正確で意図どおりのワークフローを実装する。
3. **No Guessing Versions or Dependencies**: 依存・GitHub Actions（例 Tauri v2 だからと `tauri-action@v2` を推測する等）・ライブラリのバージョンを、公式リリースタグ/ドキュメントで確認せずに推測・仮定しない。バージョンの当て推量は即 CI 失敗を招く。マニフェスト（`Cargo.toml` / `Cargo.lock`）・リリースノート・公式ドキュメントを `Read` で確認してから上げる。
4. **Record Mistakes into Memory**: 知識不足や誤った前提で失敗したら、正しい手順を確かめて作業を直す。その手順をずっと守る決まりにするのは、5章のとおり、文案を見せ、採用が決まったときだけにする。

## ツールの対応関係 (旧プロバイダ → Claude Code)

過去のドキュメントに他社エージェント (Antigravity / Gemini / Jules) のツール名が残っている場合は、以下に読み替える:

| 旧表記 | Claude Code での実体 |
|---|---|
| `view_file` / ファイル閲覧 | `Read` (PNG/JPG/PDF も描画可) |
| `grep_search` / コード検索 | `Grep` / `Glob` |
| `notify_user` / ユーザー確認 | 平文でユーザーに尋ねる、または `AskUserQuestion` |
| サブエージェント委譲 | `Task`/`Agent` ツール (並列可)、大規模な多段オーケストレーションは `Workflow` |
| `/gemini review` (PR ボット) | `/code-review` スラッシュコマンド、または GitHub PR レビュー |
| AI スクラッチ領域 | ハーネス提供の session-local scratchpad / 一時ディレクトリ |

