# rebase

動くとき: push できる人が PR に `merge: run` ラベルを付けた、PR に `/merge` とコメントした。フォークからの PR と、main 以外がベースの PR では動かない。

1. ワークフローが PR のブランチを `origin/main` に rebase する。
2. コンフリクトしたら、保護されたパス（`.github/` `.agents/` `docs/agents/`）でなければ、Claude が `.agents/skills/rebase/SKILL.md` にしたがってファイルを直す。Claude はファイルを直すだけで、git は触らない。ワークフローが、コンフリクトしていたファイルだけを（マーカーが残っていないのを確かめてから）`git add` し、`git rebase --continue` で進める。次のコミットでもコンフリクトしたら中止する。
3. rebase 後の差分が、元の PR が触っていないファイルを変えていたら中止する。
4. `npm ci`、`npm test`、`npm run build` が通ったら、ワークフローの `GITHUB_TOKEN` を明示して `--force-with-lease` で push する（claude-code-action が終わるとその App トークンは失効するため）。CI もそのブランチで起動する。
5. コメントして review に渡す。

マージは人がする。oxc-factory の「ラベルや /merge がマージの指示でもある」は、ここでは「review まで回す」に置きかえている。

- Claude が `resolved: true` を返さなかったとき、または片方の削除ともう片方の変更・リネームがぶつかったとき、両側が同じファイルを別々の名前にリネームしたとき（マーカーが出ない）は、自動では確定せずに中止して、人に任せます。
