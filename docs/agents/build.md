# build

動くとき: `plan: approved` か `implement: run` ラベルが付いた、build の PR（本文に `<!-- factory-build: issue=#N task=ID -->` があるもの）がマージされた。

1. `.github/factory/build-task.mjs` が次のタスクを選ぶ。
   - `implement: run`: イシューそのものが1タスク。
   - それ以外: 最新のボードを読み、マージ済みの build PR からどのタスクが終わったかを見て、依存が全部マージ済みの最初のタスクを選ぶ。開いている PR があるタスクは飛ばす。
2. Claude が `.agents/skills/build/SKILL.md` にしたがって、タスクのファイル範囲の中で作り、`npm test` と `npm run build` を通す（作業ツリーを編集するだけ）。
3. ワークフローが `factory/build-<番号>-<タスク>` に commit し、ポリシーとテスト・ビルドを確かめて push し、PR を出す。本文にマーカーを入れるので、マージされると次のタスクが始まる。

マージは人がする。
