---
name: jh-svguest-release
description: Release svguest across GitHub, GitHub Pages, www.svguest.online and the existing BioAnno plugin listing. Use when asked to release, publish, ship, tag or deploy svguest, update the live site, prepare release notes or sync a published version to BioAnno.
---

# Releasing svguest

Every production release (patch, minor or major) includes the BioAnno update in step 7 unless the user limits the scope. For a BioAnno-only update of an existing release, start at step 7. For narrower tasks such as drafting notes or checking a deployment, do only the requested work.

The live sites change only on a release: GitHub Pages (`jieqianghe.github.io/svguest/`) and the EdgeOne Pages mirror (`www.svguest.online`, production environment) both deploy from the `release` branch, root folder. `main` takes every commit; `release` only moves when a version ships. EdgeOne's preview environment (all other branches) has auto-deploy off, so pushes to `main` deploy nowhere.

Order matters: tag before `gh release create` (otherwise gh makes its own tag on the default branch), and move `release` only to a commit that carries the new version.

## 1. Pick the version

Semver from the last tag (`git describe --tags --abbrev=0`), by the user's rules in CLAUDE.md › Repo rules › Version numbers: bug fixes → patch, new features or a changed way of working → minor (the test: a What's new card means minor, no card means patch), broken compatibility with files, settings or the plugin people saved → major. A release takes the highest level among its changes. Ask the user if unsure.

## 2. Bump the version (commit to `main`)

The version appears in exactly four places, all the string `vX.Y.Z`:

- `app.html` line 2 (head comment) and the `#mBrand` `title` in the top bar;
- `index.html` line 2 (head comment) and the footer (`svguest vX.Y.Z · © …`).

```bash
old=$(git describe --tags --abbrev=0); new=vX.Y.Z
grep -c "$old" app.html index.html        # expect 2 and 2
sed -i "s/$old/$new/g" app.html index.html # macOS: sed -i ''
grep -c "$new" app.html index.html        # expect 2 and 2
```

The What's new card (`WNS` in `app.html` › 01a Data: newest first, one entry per minor version with `v:'X.Y'` and no `v` prefix, chip, lead, four rows, optional `note` and `also`, plus the animated `#mWnG` hero) shows once on the first start of each minor version; prepend a new entry to `WNS` for a minor release, in user terms, every claim matching the app, and add its Chinese to `ZH` (01b) word for word, or it stays English in Chinese mode. Show only the current release in the card. Keep the Release notes link. Check both languages for any leftover history list or empty divider. A patch release leaves `WNS` and its hero alone and shows no new card.

The README carries no release steps (the user wants it short); this skill is the only place for them. The plugin has no version field of its own; it carries `app.html`, so rebuild it:

```bash
bash .claude/skills/jh-html-to-tbtools-plugin/scripts/svguest-repack.sh .
unzip -p svguest.plugin svguest/index.html | grep -c "$new"   # expect 2
```

(Java changes since the last release need the full `build.sh` instead; see that skill.) Syntax-check every inline `<script>` of both pages (see CLAUDE.md › Testing), then commit (`svguest vX.Y.Z: …`) and push `main`.

## 3. Tag and move `release`

```bash
git tag -a "$new" -m "svguest $new"
git push origin "$new"
git push origin main:release
git ls-remote origin "refs/tags/$new" refs/heads/release refs/heads/main
```

`release` and the tag's `^{}` must name the same commit. Never force-push `release` backwards without asking: that rolls the live site back.

`release` is permanent: never delete it, and never offer it when cleaning up branches (only `claude/…` and other work branches go). If it is missing, recreate it at the latest tag's commit (`git push origin <tag>^{commit}:refs/heads/release`) and tell the user; the sites keep serving their last build meanwhile, but a rebuild would fail. A GitHub ruleset on `release` with only "Restrict deletions" guards it (not "Restrict updates", which would block step 3).

## 4. Release notes (confirm with the user first)

Draft in English, short, in a file outside the repo (scratchpad), and show it to the user before publishing:

- one sentence on what svguest is (the tagline from README), then `**Live:** https://www.svguest.online`;
- what changed since the last release (`git log --oneline <old>..<new>`), grouped as a few bullets in user terms, not commit messages; the first release listed the main features instead;
- the TBtools plugin: download `svguest_vX.Y.Z.plugin`, TBtools-II › Install Plugin; SVG Chat with TBtools' built-in model needs **TBtools v2.558 or later**, no API key; or the user's own paid ChatGPT plan;
- `app_vX.Y.Z.html` is the whole editor, offline in any modern browser; licence GPL-3.0-or-later.

Every claim must match the app (CLAUDE.md › Cover page has the rules). The notes live on the Release page only: never commit `notes.md`.

## 5. Publish

```bash
a=$(mktemp -d); v=${new#v}   # release assets carry the version; the repo keeps app.html / svguest.plugin
cp app.html "$a/app_v$v.html"; cp svguest.plugin "$a/svguest_v$v.plugin"
gh release create "$new" "$a/app_v$v.html" "$a/svguest_v$v.plugin" --title "svguest $new" --notes-file notes.md --latest
gh release view "$new"
gh api repos/JieqiangHe/svguest/releases/latest --jq .tag_name   # expect $new
rm notes.md; git status                                           # clean
```

Edit notes later with `gh release edit "$new" --notes-file notes.md`.

Keep the two versioned files in `$a` for BioAnno. For a release with a new What's new card, follow **CLAUDE.md › Release images** to produce and inspect both dark images. Use the Chinese long JPEG for the post and deliver both images to the user.

## 6. Check the sites

- GitHub Pages: `gh api repos/JieqiangHe/svguest/pages` → `source` `{"branch":"release","path":"/"}`, `status` `built`; the cover's footer shows the new version.
- EdgeOne (this sandbox can reach it, checked 31 Oct 2026; a cloud sandbox may not): `curl -s https://www.svguest.online/app.html | cmp - app.html` verifies the deployed build (both sites matched the tagged commit for v1.2.0). The console › svguest › 项目概览 shows a new production deployment from `release` at the tagged commit (the 代码源 line may still read `main`; the commit is what counts). If it didn't auto-deploy: 构建部署 › deploy production from `release`.

## 7. Update the existing BioAnno plugin

### Start in the right-hand in-app browser

For both full releases and BioAnno-only updates, **prefer the visible in-app browser (`iab`) in the right-hand panel**. Reuse the existing BioAnno tab there or open the [public detail page](https://bioanno.com/plugin-detail/1328) with `visible: true`. Check the listing and sign-in state there first, even if Chrome is already signed in. Use the same tab for editing, image and attachment uploads, and final public verification.

If the in-app browser is unavailable or cannot complete a step, fall back to a signed-in browser such as Chrome. Before resuming, check the public listing for changes and continue from the first unfinished step. Avoid opening a second draft or repeating an upload.

### Prepare the published files

Compare the listing with the exact published GitHub tag (`new=vX.Y.Z`). If the user already completed the update, verify and finish. If the same version is incomplete, repair only the missing parts in place. Stop on a newer version or an ambiguous target.

Reuse step 5's files. If they are missing, set `a=$(mktemp -d)` and run `gh release download "$new" --dir "$a" --pattern "svguest_${new}.plugin" --pattern "app_${new}.html"` from this repo. Check the release and both files before editing.

```bash
gh release view "$new" --json tagName,isDraft,isPrerelease,assets \
  --jq '{tagName,isDraft,isPrerelease,assets:[.assets[]|{name,size,digest}]}'
shasum -a 256 "$a/svguest_${new}.plugin" "$a/app_${new}.html"
unzip -tq "$a/svguest_${new}.plugin"
unzip -p "$a/svguest_${new}.plugin" svguest/index.html | grep -Fc "$new"  # expect 2
```

Confirm the tag is the intended public release and each SHA-256 matches its GitHub asset. If a digest is absent, compare bytes against a fresh download of that asset. Resolve any mismatch before uploading.

### Edit the listing in the signed-in browser

1. Open [个人中心](https://bioanno.com/personal) → 我的提问 → the **插件** row for `svguest` → **编辑**. Confirm the existing [editor](https://bioanno.com/release-plugin/1328) belongs to the user's svguest listing. Keep its ID, 简介, 预览图, pricing, discussion settings, links and older entries intact. Never create a second listing.
2. Set **标题** to `svguest vX.Y.Z`. In **添加内容**, put the caret at the start of the first paragraph. Prepend a bold `YYMMDD svguest vX.Y.Z` using today's date on the user's Mac (`date +%y%m%d`). Press Enter twice, then move up to the empty line between the new heading and the previous entry. For example, the v1.34.0 entry began with `261224 svguest v1.34.0`.
3. On that line use the editor's image menu → **上传图片** to insert this release's Chinese `svguest-X.Y-<feature>-dark.jpg`. Select the image, choose **50%** on its toolbar and verify it loads at half the content width. Keep the original JPEG intact. For a patch without a new image, use a short Chinese sentence describing the actual fix on that line. Never reuse an earlier version's image.
4. Under **附件 → 文件**, click the blue **点击上传** inside the drop area. Choose `svguest_vX.Y.Z.plugin` and `app_vX.Y.Z.html` together, plugin first. The preview image has its own upload button. Once both new names appear, remove only the superseded plugin and HTML from the attachment list with their row × controls. Preserve unrelated files. BioAnno may prefix stored names with `UUID@`.
5. Recheck the title, single new entry, image width or patch text, intact history, settings and attachment pair. If nobody has submitted yet, click **保存并更新** once. File uploads can finish during submission. Wait for both files and the save to finish.

### Verify and resume safely

Reopen the public detail page after saving. Check the title, one dated entry above the previous release, the loaded 50%-width image or patch text, and both versioned downloads. Report the BioAnno link and verified status alongside the GitHub release and site checks.

If the session needs sign-in, ask the user to sign in and resume on the same listing. If a save times out or someone else submits, inspect the live result before any retry. Retry only a confirmed missing change. Report any unresolved step separately and resume from it without recreating the GitHub release or duplicating a BioAnno entry.

## In a cloud sandbox (claude.ai/code)

Some cloud sessions lack GitHub authentication, tag push access or a signed-in BioAnno browser. Complete the available steps in order. If blocked, report exactly what remains and resume at the first unfinished step when access returns. Verify the published GitHub tag and assets before syncing BioAnno.

## One-time setup (done for v1.0.0, for reference)

- `.gitattributes` keeps `.claude` and `CLAUDE.md` out of the Release source archives (`export-ignore`).
- Pages source: `gh api -X PUT repos/JieqiangHe/svguest/pages -f "source[branch]=release" -f "source[path]=/"`.
- EdgeOne: 项目设置 › 环境管理 › 生产 › 关联分支 `release`, 自动部署 on.
