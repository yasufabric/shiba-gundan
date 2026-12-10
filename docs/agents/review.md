# review

動くとき: PR が開かれた／push された／開き直された／ready になった、PR に `/review` とコメントした、rebase が終わった。フォークからの PR では動かない。

1. main をチェックアウトし、PR の head を `origin/pr-<番号>` として取ってくるだけ。PR のコードは実行しない。
2. Claude が `.agents/skills/review/SKILL.md` にしたがって差分を読み、`AGENTS.md`（main のもの）のルールと照らす。
3. 判定（approve / changes requested）とレビュー、ブロッキングな指摘の一覧を PR にコメントする。
4. build の PR（`factory/build-*`）で changes requested なら、[修正ラウンド](build.md#修正ラウンドfix-round)が続けて動く（1 PR 2 回まで）。

review はマージも承認（GitHub の正式な approve）もしない。oxc-factory と違い、マージはいつも人がする。
