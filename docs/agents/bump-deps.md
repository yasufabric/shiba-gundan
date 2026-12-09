# bump-deps

毎週月曜 11:00 JST（cron `0 2 * * 1`）か、Actions 画面の手動実行で動く。

1. すでに `factory/bump-deps-*` の PR が開いていれば、何もしない。
2. Claude が `.agents/skills/bump-deps/SKILL.md` にしたがって、作業ツリーの依存を上げる（commit も push もしない）。
3. ワークフローが `factory/bump-deps-<年>-w<週>` に commit し、ポリシーを確かめ、`npm ci` / `npm test` / `npm run build` を通す。禁止パスを変えていたり、テストかビルドが落ちたら push しない。
4. push して、PR を出す。CI（`ci.yml`）もそのブランチで起動する。
5. 変更したパスが全部 `auto_merge.bump-deps` に入っていて、リポジトリの auto-merge が有効なら `gh pr merge --auto --squash` を付ける。CI が通ったら GitHub がマージする。無効ならコメントして開いたままにする。

直接マージはしない。
