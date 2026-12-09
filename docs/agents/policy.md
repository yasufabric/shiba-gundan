# ポリシー（`.agents/policy.json`）

```json
{
  "bump_deps_forbidden": [".github/", ".agents/", "docs/agents/"],
  "triage_forbidden": [".github/", ".agents/", "docs/agents/"],
  "auto_merge": {
    "triage-fix": [],
    "bump-deps": ["package.json", "package-lock.json"],
    "planned-task": []
  }
}
```

チェックするのは `.github/factory/policy-check.mjs`。ポリシーは**ベースブランチ（main）のもの**を読むので、PR の中で書き換えても効かない。

- `bump_deps_forbidden`: bump-deps の PR が変えてはいけないパス。bump-deps は `triage_forbidden` のパスも変えられない。
- `triage_forbidden`: triage の修正と build のタスクが変えてはいけないパス。
- `auto_merge`: 種類ごとに、人なしでマージしてよいパス。**変更したパスが全部**この中に入っているときだけ。空なら人がマージする。
- 書き方: ディレクトリは最後に `/`、ファイルはそのまま。`*` `?` はそのディレクトリの中だけ、`**` は何段でも。大文字小文字は区別しない。
- 書いてあっても自動マージしないもの: `.github/`、`.agents/`、`docs/agents/`、シンボリックリンク。
- ポリシーが壊れていたら（JSON が不正、知らない項目、シンボリックリンクなど）、「無効」として扱い、PR を作らない。
