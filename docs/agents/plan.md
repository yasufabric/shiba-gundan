# plan

動くとき: push できる人がイシューに `plan: run` ラベルを付けた。

1. Claude が `.agents/skills/plan/SKILL.md` にしたがって、タスクボードを作る。
2. ボードはイシューのコメントとして出す。先頭が `<!-- factory-plan:v1 -->`、そのあとに `json` ブロック（summary / tasks / questions）とチェックリスト。
3. オーナーが読んで、よければ `plan: approved` を付ける。build が最初のタスクを始める。
