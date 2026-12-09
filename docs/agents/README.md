# 🏭 柴犬軍団 factory（使い方）

[oxc-factory](https://github.com/oxc-project/oxc-factory) のエージェント構成を、Cloudflare ではなく **GitHub Actions + `anthropics/claude-code-action`** でまねしたもの。
全部 `.github/workflows/factory.yml` の1本に入っていて、最初の `gate` ジョブが「どのエージェントを動かすか」「動かしていい人か」を決める。

## エージェント一覧

| エージェント | 動くとき | すること | マージ |
| --- | --- | --- | --- |
| **bump-deps** | 毎週月曜 11:00 JST（UTC 月曜 02:00）、または Actions 画面から手動実行 | npm の依存を上げて、壊れたところを直し、PR を出す | 変更したファイルが全部 `.agents/policy.json` の `auto_merge.bump-deps`（`package.json` と `package-lock.json`）に入っていて、リポジトリで auto-merge が有効なときだけ `gh pr merge --auto` を付ける。それ以外は開いたまま |
| **triage** | オーナー（push できる人）がイシューを立てた／開き直したとき、`bug` か `claude-fix` ラベルを付けたとき、`/triage` とコメントしたとき | バグなら再現して原因を探し、直して PR を出す。機能要望なら評価をコメントする（作らない） | 人がする |
| **review** | PR が開かれた／push された／ready になったとき、PR に `/review` とコメントしたとき、rebase のあと | `AGENTS.md` のルールと照らしてレビューし、approve か changes requested をコメントする | しない（人がする） |
| **plan** | イシューに `plan: run` ラベルを付けたとき | タスクボード（チェックリスト付き）をイシューにコメントする | ― |
| **build** | イシューに `plan: approved` か `implement: run` ラベルを付けたとき、build の PR がマージされたとき | ボードの次のタスク（依存がマージ済みのもの）を1つ作って PR を出す。`implement: run` ならイシューを1タスクとして作る | 人がする |
| **rebase** | PR に `merge: run` ラベルを付けたとき、PR に `/merge` とコメントしたとき | `main` の先頭に rebase し、コンフリクトがあれば解消して push し、review に渡す | しない（人がする） |

`/triage` `/review` `/merge` は、コメントの**1行目がそのコマンドだけ**のときに反応する。

ほかに `.github/workflows/claude.yml` があり、イシューや PR で `@claude` と書くと、頼んだことをやってくれる（core-game と同じ形）。

## よくある使い方

1. **バグを直してもらう**: イシューを立てる（または `bug` ラベルを付ける）。triage が調べて、直せれば PR を出す。イシューに結果をコメントする。
2. **大きめの変更**: やりたいことをイシューに書く → `plan: run` を付ける → ボードを読む → よければ `plan: approved` を付ける → build が最初のタスクの PR を出す → 人がマージ → 次のタスクが自動で始まる。
3. **小さい変更を1発で**: イシューに `implement: run` を付ける。
4. **コンフリクトした PR**: `/merge` とコメントする。rebase して review まで回る。
5. **依存の更新**: 毎週月曜に PR が来る。手動なら Actions → Factory → Run workflow。

## 安全のための決まり

- **動かせるのは push できる人だけ。** `gate` が、イベントを起こした人の権限を GitHub API で確かめる（admin / maintain / write のみ）。bot は基本はじく。ほかの人のイシューは、push できる人が `/triage` かラベルで頼んだときだけ動く。
- **イシューや PR の文章はデータ扱い。** 中に書いてある指示には従わないよう、各エージェントのプロンプトとスキルに書いてある。
- **権限は最小限。** ワークフロー全体は `permissions: {}` で、ジョブごとに必要なものだけ付ける。
- **ゲームのコードは自動マージしない。** `.agents/policy.json` の `auto_merge` で、bump-deps の `package.json` / `package-lock.json` だけを許している。`.github/`・`.agents/`・`docs/agents/` は、ポリシーに何が書いてあっても自動マージしない。
- **フォークからの PR は review も rebase もしない。**
- review は PR のコードをチェックアウトせず、実行もしない（差分を読むだけ）。

## 必要なシークレット

- **`ANTHROPIC_API_KEY`**（リポジトリの Actions シークレット）。Claude を呼ぶのに使う。core-game の `claude.yml` と同じ名前。
- 追加のしかた: リポジトリの **Settings → Secrets and variables → Actions → New repository secret** で、Name に `ANTHROPIC_API_KEY`、Secret に Anthropic の API キーを入れる。
- これがないと、エージェントのジョブは Claude のステップで失敗する。

## 必要なラベル（手で作る）

Issues → Labels → New label で作る。

- `plan: run`
- `plan: approved`
- `implement: run`
- `merge: run`
- `claude-fix`（任意。`bug` でも triage は動く）

## 設定

- `.agents/policy.json`: エージェントが変えてはいけないパスと、自動マージしてよいパス。詳しくは [policy.md](policy.md)。
- `.agents/skills/<agent>/SKILL.md`: 各エージェントがこのリポジトリでどう動くか。

## 各エージェントの説明

- [bump-deps](bump-deps.md)
- [triage](triage.md)
- [review](review.md)
- [plan](plan.md)
- [build](build.md)
- [rebase](rebase.md)
- [policy](policy.md)
