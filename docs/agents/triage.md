# triage

動くとき: push できる人がイシューを立てた／開き直した、`bug` か `claude-fix` ラベルを付けた、`/triage` とコメントした。

1. Claude が `.agents/skills/triage/SKILL.md` にしたがってイシューを読み、種類（bug / feature / docs / …）を決める。
2. バグなら `test/` のヘッドレステストや `npx tsx` で再現し、原因を `path:line` で示す。直せれば回帰テスト付きで直し、`factory/triage-<番号>` に push する。
3. 機能要望なら accept / decline / discuss を理由付きでコメントする。作らない。
4. ワークフローがポリシーを確かめ、変更があれば `Refs #<番号>` 付きの PR を出し、イシューにレポートをコメントする。
