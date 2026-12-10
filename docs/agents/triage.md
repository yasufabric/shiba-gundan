# triage

動くとき: push できる人がイシューを立てた／開き直した、`bug` か `claude-fix` ラベルを付けた、`/triage` とコメントした。

`/triage` は再実行用。イシューにもう triage のコメント（`### 🏭 triage`）があり、そのあとに人のコメントがなければ、二重実行を防ぐため何もしない。新しい情報をコメントしてから `/triage` すると、もう一度調べる。

1. Claude が `.agents/skills/triage/SKILL.md` にしたがってイシューを読み、種類（bug / feature / docs / …）を決める。
2. バグなら `test/` のヘッドレステストや `npx tsx` で再現し、原因を `path:line` で示す。直せれば回帰テスト付きで直す（作業ツリーを編集するだけ。commit と push はワークフローがやる）。
3. 機能要望なら accept / decline / discuss を理由付きでコメントする。作らない。
4. イシューの作者が OWNER/MEMBER/COLLABORATOR でないときは、Claude に編集ツールを渡さない。調査とコメントだけ。
5. ワークフローが `factory/triage-<番号>` に commit し、ポリシーとテスト・ビルドを確かめて push し、変更があれば `Refs #<番号>` 付きの PR を出し、イシューにレポートをコメントする。
