# AGENTS.md

Claude Code、Codex、そのほかのAIエージェントと人が、同じ規則で作業します。規則の本文は [CLAUDE.md](CLAUDE.md) にあるので、作業の前に全文を読んでください。

## コミットメッセージ

- [.agents/skills/core_commit_standard/SKILL.md](.agents/skills/core_commit_standard/SKILL.md) の形式 (Conventional Commits、件名と本文は日本語) に従う。本文には、変えたこと、変えた理由 (何を防ぐか、何が良くなるか。誰の依頼や指摘かは書かない)、確かめたこと (流したテストとコマンドとその結果、確かめていないこと) を書き、件名だけのコミットにしない。
- PR の説明文も同じ内容で書く。マージはマージコミット (`gh pr merge --merge`) で行い、squashとrebaseは使わない。PRのタイトルと説明文がマージコミットの件名と本文になり、途中のコミットもそのままmainに残る。
- 途中のコミットは、行ったことをそのまま書いて積み重ねる。コミットした後は、pushの前でも、amend、rebase、resetで整理せず、直しを次のコミットで足す。書き換えてよいのは、シークレットのように公開できないものが入ったときだけである。
- 版とCHANGELOGは、mainへマージしたPRのタイトルの型から作る。タイトルには、PRの全体で利用者に届く変更の型を付ける。途中のコミットの型は、版にもCHANGELOGにも影響しない。説明文に上書きの行 (`BEGIN_COMMIT_OVERRIDE`) があるときだけ、タイトルの代わりに、その中身から作る。
