# rebase

動くとき: push できる人が PR に `merge: run` ラベルを付けた、PR に `/merge` とコメントした。フォークからの PR と、main 以外がベースの PR では動かない。

1. ワークフローが PR のブランチを `origin/main` に rebase する。
2. コンフリクトしたら、保護されたパス（`.github/` `.agents/` `docs/agents/`）でなければ、Claude が `.agents/skills/rebase/SKILL.md` にしたがってファイルを直す。ワークフローが `git rebase --continue` で進める。
3. rebase 後の差分が、元の PR が触っていないファイルを変えていたら中止する。
4. `npm ci`、`npm test`、`npm run build` が通ったら、`--force-with-lease` で push する。
5. コメントして review に渡す。

マージは人がする。oxc-factory の「ラベルや /merge がマージの指示でもある」は、ここでは「review まで回す」に置きかえている。
