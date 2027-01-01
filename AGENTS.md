# AGENTS.md

Claude Code、Codex、そのほかのAIエージェントと人が、同じ規則で作業します。規則の本文は [CLAUDE.md](CLAUDE.md) にあるので、作業の前に全文を読んでください。

## コミットメッセージ

- [.agents/skills/core_commit_standard/SKILL.md](.agents/skills/core_commit_standard/SKILL.md) の形式 (Conventional Commits、件名と本文は日本語) に従う。本文には、変えたこと、変えた理由 (本人のどの依頼や指摘を受けたか)、確かめたこと (流したテストとコマンドとその結果、確かめていないこと) を書き、件名だけのコミットにしない。
- PR の説明文も同じ内容で書く。マージはマージコミット (`gh pr merge --merge`) で行い、squashとrebaseは使わない。PRのタイトルと説明文がマージコミットの件名と本文になり、途中のコミットもそのままmainに残る。
- `feat`、`fix`、`perf`、`revert` の型は、PRのタイトルにだけ付ける。破壊的変更は、PRのタイトルの `!` か、説明文の `BREAKING CHANGE:` で示す。途中のコミットには、どちらも書かない。アプリの動作を変える途中のコミットは、型を付けずに `core: 要約` の形で書く。release-pleaseは途中のコミットも読むので、途中のコミットにも付けると、CHANGELOGに同じ変更が二重に載り、版が余分に上がることがある。
