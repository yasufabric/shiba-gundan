# bump-deps

毎週月曜 11:00 JST（cron `0 2 * * 1`）か、Actions 画面の手動実行で動く。

1. すでに `factory/bump-deps-*` の PR が開いていれば、何もしない。
2. Claude が `.agents/skills/bump-deps/SKILL.md` にしたがって依存を上げ、`npm test` と `npm run build` を通し、`factory/bump-deps-<年>-w<週>` に push する。
3. ワークフローがポリシーを確かめる。禁止パスを変えていたら PR を作らない。
4. PR を出す。
5. 変更したパスが全部 `auto_merge.bump-deps` に入っていて、リポジトリの auto-merge が有効なら `gh pr merge --auto --squash` を付ける。CI が通ったら GitHub がマージする。無効ならコメントして開いたままにする。

直接マージはしない。
