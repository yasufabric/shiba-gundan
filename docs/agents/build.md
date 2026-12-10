# build

動くとき: `plan: approved` か `implement: run` ラベルが付いた、build の PR（本文に `<!-- factory-build: issue=#N task=ID -->` があるもの）がマージされた。

1. `.github/factory/build-task.mjs` が次のタスクを選ぶ。
   - `implement: run`: イシューそのものが1タスク。
   - それ以外: 最新のボードを読み、マージ済みの build PR からどのタスクが終わったかを見て、依存が全部マージ済みの最初のタスクを選ぶ。開いている PR があるタスクは飛ばす。
2. Claude が `.agents/skills/build/SKILL.md` にしたがって、タスクのファイル範囲の中で作り、`npm test` と `npm run build` を通す（作業ツリーを編集するだけ）。
3. ワークフローが `factory/build-<番号>-<タスク>` に commit し、ポリシーとテスト・ビルドを確かめて push し、PR を出す。本文にマーカーを入れるので、マージされると次のタスクが始まる。

## 修正ラウンド（fix round）

oxc-factory の「Fix rounds」をまねたもの。build の PR（ブランチ `factory/build-*`）に review が changes requested を出したら、同じ run で `fix-round` → `fix-round-push` の2つのジョブが続けて動く。

1. **`fix-round`（書き込みトークンなし）**: main の `.github/factory/` を先に写す。review したコミットから PR が動いていたら何もしない。上限内なら、PR に `<!-- factory-fix-round: N -->` 付きのコメントでラウンドを確保してから始める（同じ PR のラウンドは concurrency で1つずつなので、2つの review が同じラウンドを取ることはない）。PR の head をチェックアウトし、review ジョブが記録した要約とブロッキングな指摘（ジョブの出力。PR のコメントからは読まない）を Claude に渡す。Claude は作業ツリーを直すだけ。Claude が最後まで終わらなかったら（ターン上限やエラー）、途中の変更は使わない。終わったら差分をパッチにし、`npm ci`・`npm test`・`npm run build` を通す。
2. **`fix-round-push`（新しいランナー、PR のコードは動かさない）**: パッチをラウンド開始時の head に当て、`commit-and-push.sh` で PR 全体をポリシー（`.github/` `.agents/` `docs/agents/` 禁止）で確かめて commit し、その head からの fast-forward のときだけ push する。結果を PR にコメントし、CI と review をもう一度動かす。
3. **1 PR につき 2 回まで**（github-actions[bot] の `factory-fix-round` コメントを数える。push できなかったラウンドも数える）。3 回目が必要になったら、人が直すようにコメントして止まる。

コンフリクトは修正ラウンドではなく rebase（`/merge` か `merge: run`）が扱う。

マージは人がする。
