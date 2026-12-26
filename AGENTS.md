# AGENTS.md

This file provides guidance to coding agents working in this repository.

`CLAUDE.md` in the same directory is the same guidance in long form: every rule below, with its date, the measurements behind it and the history of what was tried and dropped. Read the matching section there before a non-trivial change — it is 226 KB, so grep it rather than reading it whole.

## What this repository is

svguest, a one-file SVG editor for touching up ggplot2/svglite/Inkscape figures.

- `app.html` — the whole editor (CSS, JS and two base64 fonts inline). This is the product.
- `index.html` — the cover page (static, English only, not shipped in the plugin).
- `svguest.plugin` — TBtools plugin; it carries its own copy of `app.html` as `svguest/index.html`.
- `fonts/` — `build-fonts.py`, the two subset woff2 files and their SIL OFL texts. `fonts/src/` holds the downloaded originals and is gitignored.
- `asset/` contains `logo.svg`, `logo-dark.svg`, `svgcase-lockup.svg`, `svgcase-lockup-dark.svg`, `tbtools.svg`, `bioanno.svg` and the cover video `story.mp4`.
- `README.md`, `LICENSE`, `CLAUDE.md`.
- Live at https://www.svguest.online and https://jieqianghe.github.io/svguest/, both deployed from the `release` branch, which moves only when a version ships.

There is no build step, no package manager, no bundler and no test suite in the repo. Do not add one.

## Commands

Syntax-check and architecture-audit every inline `<script>` of both pages (must pass before any commit; ratchet metrics in `app.html` must never increase):

```bash
NODE=~/.local/share/mamba/envs/nodejs_26.13.0/bin/node
if [ ! -x "$NODE" ]; then NODE=~/.local/share/mamba/envs/playwright_1.65.1/bin/node; fi
"$NODE" -e '
const fs=require("fs");
for(const f of ["app.html","index.html"]){
 const src=fs.readFileSync(f,"utf8");
 const b=[...src.matchAll(/<script(?![^>]*type=["\x27]application\/json["\x27])[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).filter(t=>t.trim());
 b.forEach((x,i)=>{try{new Function(x)}catch(e){console.error("SYNTAX_FAIL",f,i,e.message);process.exit(1)}});
 if(f==="app.html"&&b.some(x=>/catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(x))){
  console.error("FAIL: empty catch in an editor script, including bootstrap code");
  process.exit(1);
 }
 console.log(f,b.length,"script blocks OK");
}
function audit(raw){
const lines=raw.split("\n");
const headStyles=(raw.split("</head>")[0].match(/<style\b/g)||[]).length;
const jsStart=lines.findIndex(l=>l.trim()==="\x27use strict\x27;");
const firstB=lines.findIndex((l,i)=>i>jsStart&&/^\/\/\s*══\s*\d{2}/.test(l));
const toc=lines.slice(jsStart+1,firstB).map(l=>(/^\/\/\s*(\d{2}[a-z]?)\s+/.exec(l)||[])[1]).filter(Boolean);
const bans=[];
for(let i=firstB;i<lines.length;i++){const m=/^\/\/\s*══\s*(\d{2}[a-z]?)\b/.exec(lines[i]);if(m)bans.push({c:m[1],l:i+1})}
if(jsStart<0||firstB<0||!toc.length)throw Error("Missing section index");
const drift=Array.from({length:Math.max(toc.length,bans.length)},(_,i)=>
 bans[i]?.c!==toc[i]?`${toc[i]}!=${bans[i]?.c}@L${bans[i]?.l}`:null).filter(Boolean);
if(new Set(toc).size!==toc.length)throw Error("Duplicate section");
let blob=false,over120=0;
for(const l of lines){
 if(/\/\*\s*(?:fonts|blob):start\s*\*\//.test(l))blob=true;
 if(!blob&&!/^const PFOG=/.test(l)&&l.length>120)over120++;
 if(/\/\*\s*(?:fonts|blob):end\s*\*\//.test(l))blob=false;
}
const bigFns=[];
for(let i=firstB;i<lines.length;i++){
 const m=/^\s{0,2}(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/.exec(lines[i]);
 if(!m)continue;
 const ind=lines[i].match(/^\s*/)[0];let j=i+1;
 while(j<lines.length&&!lines[j].startsWith(ind+"}")&&!/^\/\/\s*══/.test(lines[j])&&!new RegExp(`^${ind}(?:async\\s+)?function\\s+`).test(lines[j]))j++; const span=lines[j]?.startsWith(ind+"}")?(j-i+1):1; if(span>150)bigFns.push(`${m[1]}@L${i+1}(${span}L)`);
}
const js=lines.slice(jsStart).join("\n");
const typeofInternal=(js.match(/typeof\s+(?!(?:window|document|navigator|CompressionStream|DecompressionStream|ResizeObserver|IntersectionObserver|showSaveFilePicker|showDirectoryPicker)\b)[A-Za-z0-9_$]+\s*[!=]==\s*\x27function\x27/g)||[]).length;
const emptyCatch=(js.match(/catch\s*(?:\([^)]*\))?\s*\{\s*\}/g)||[]).length;
if(blob)throw Error("Unclosed blob marker");
return {drift,metrics:{headStyles,tocDrift:drift.length,over120,fnsOver150L:bigFns.length,typeofInternal,emptyCatch}};
}
const {metrics,drift}=audit(fs.readFileSync("app.html","utf8"));
const previous=audit(require("child_process").execFileSync("git",["show","HEAD:app.html"],
 {encoding:"utf8",maxBuffer:32*1024*1024})).metrics;
console.log("AUDIT",JSON.stringify(metrics));
const worse=Object.keys(metrics).filter(k=>metrics[k]>previous[k]);
if(metrics.headStyles>2||drift.length||worse.length){
 console.error("FAIL: style count, TOC drift or increased debt",drift,worse);
 process.exit(1);
}
'
```

Compare the working file with HEAD before staging a commit. Allow at most two head stylesheets and zero mismatches.
The audit reports the historical line-based counts for comparability. It approximates function spans and feature tests.
For structural work also parse all scripts in a temporary scratchpad. Check nested functions and callbacks, module
boundaries, top-level initialization order and actual host probes. Verify exports independently in Chromium.

Rebuild the plugin after **every** `app.html` change (keeps `svguest.jar`, needs no JDK):

```bash
bash .claude/skills/jh-html-to-tbtools-plugin/scripts/svguest-repack.sh .
unzip -p svguest.plugin svguest/index.html | grep -c "vX.Y.Z"   # expect 2
```

Java-side changes instead need `build.sh` from that skill (JDK from micromamba `openjdk_25.0.2` plus the TBtools main jar; if the jar is absent, use the skill's stub path).

Rebuild the embedded interface fonts after changing any interface copy:

```bash
~/.local/share/mamba/envs/python_3.14.7/bin/python fonts/build-fonts.py
```

(That interpreter has `fonttools` and `brotli`; the system `python3` does not.)

Release: follow `.claude/skills/jh-svguest-release/SKILL.md` step by step. `gh` is at `~/.local/share/mamba/envs/gh_2.102.0/bin/gh` and already logged in.

Push with SSH; HTTPS auth fails here: `git push git@github.com:JieqiangHe/svguest.git HEAD`.

## Verification in practice

There is no test command. Verification means headless Chromium scripts kept **outside** the repo (a scratchpad under `/tmp`), and they are thrown away afterwards.

Playwright is already installed in micromamba, with its Chromium downloaded — do not `npm i` anything and do not run `playwright install`:

```bash
PW=~/.local/share/mamba/envs/playwright_1.65.1
NODE=$PW/bin/node
$NODE -e "const {chromium}=require('$PW/lib/node_modules/playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});await p.goto('file://$PWD/app.html');await p.screenshot({path:'/tmp/shot.png'});await b.close()})()"
```

`$PW/bin/playwright --version` says 1.65.1; the browser lives in `~/Library/Caches/ms-playwright/chromium_headless_shell-1255`. On the app's `file://` origin `localStorage` works, which is how the release images are set up: write `sgTheme`, `sgLang`, `sgSeen` (and omit `sgSeen` to make the What's new card open) with `page.evaluate`, then `page.reload()`; `colorScheme:'dark'` is followed when no `sgTheme` is saved. Element screenshots (`locator('#mWn').screenshot({omitBackground:true})`) give the card alone.

What every change should be checked against (all established practice, see CLAUDE.md › Testing):

- Untouched elements must serialise **byte-identically**; run the same scripted edit sequence on the old and new `app.html` and `cmp` the exported SVG.
- Every `data-a` action, with several kinds of selection, undone back to the original.
- Seeded fuzz runs (random clicks, drags, menus) with undo-all = original and redo-all = final.
- Pages must load offline with zero network requests (`page.route` aborting everything but `file:`).
- Only headless Chromium is available here. Safari, Firefox and real TBtools are explicitly untested in most notes — say so rather than implying coverage.

### Bug checks and second repair pass

1. Record the requested commit, working tree status and runtime versions. Save the baseline HTML outside the checkout. Reproduce each symptom with a small SVG and an assertion for the expected result.
2. Rebuild fonts after copy changes, repack the plugin, then compile all non-empty inline scripts in both pages and the plugin's extracted `svguest/index.html`. Run `node --check edge-functions/report.js` and compare the staged HTML with the plugin entry. Keep the original version and What's new data for an unversioned fix.
3. Run the baseline and edited pages with the same offline Playwright fixtures under `/tmp`. Record external requests, console errors and `pageerror`. Exercise empty, single, large and cross-parent selections, both languages at startup and after switching, mouse, touch, Ctrl+click and Escape. Test dialog cancellation, failed requests with allowed and denied origins, and preview replacement before the previous job finishes. Mock network failures locally.
4. After each completed operation, assert `pend.length === 0` and `mo.takeRecords().length === 0` before calling helpers that might commit changes. Compare untouched subtrees byte for byte. Save the original and final SVG, undo every step, then redo every step and compare the corresponding exports. Report any difference, including attribute order.
5. Repeat the same large-figure benchmark on both pages. Record the selection size, proxy state, synchronous time and longest event-loop delay after opening Export. Check that an estimate never starts a large vector export, a real export can be cancelled, and optimized selection results match uncached results on position-dependent CSS.
6. Review the diff for stale caches, pending timers, leaked URLs, detached nodes, name collisions and missing translations. Run a seeded mix of actions and interrupted edits. Turn each newly found failure into a temporary regression case, fix it and rerun the build and checks. Delete temporary scripts and inspect `git diff --check` and `git status --short` before handing off. State any browser, host or device coverage gaps.

## Code conventions in app.html (Single-File Engineering Contract)

`app.html` stays a **single, zero-build, zero-dependency offline HTML file**, but it must read like human-authored, peer-reviewable systems software.

- **Line width & diff reviewability (≤ 120 cols)**
  - Keep CSS, HTML and JS lines `≤ 120` characters so every change produces a clean, line-accurate `git diff`.
  - Wrap large embedded binary/base64 literals (embedded WOFF2 fonts, ICC profiles such as `PFOG`, large static tables) between `/* fonts:start */ … /* fonts:end */` or `/* blob:start */ … /* blob:end */` markers so formatters and line-width checks skip only those blocks.
  - One statement per line; spread multi-statement functions across indented lines (`2` spaces). Never use `&&`, `||` or comma chains for side effects — use explicit `if` / blocks.
  - Keep at most **two** `<style>` elements in `<head>`: the main stylesheet and the `@namespace` rule sheet (`30 Lock`). Never append stray `<style>` blocks for new features; place rules under their matching `/* ══ NN Name ══ */` banner inside the main `<style>`.
- **DOM whitespace & `firstElementChild` safety**
  - `unfoldLabels` joins only explicitly marked `data-fold` fields before translation. Keep original spaces in
    text and titles, omit them in comma-separated file filters, and never apply this to imported content.
  - Before formatting or breaking lines inside any `<body>` HTML element, verify whether JS accesses that element via `.firstChild`, `.lastChild`, `.nextSibling`, `.previousSibling` or `.childNodes`. Use `.firstElementChild` / `.lastElementChild` / `.children` whenever targeting Element nodes; reserve `.firstChild` strictly for intentional `Text` nodes (such as button label text swapped by `lgTx`), and keep HTML comments `<!-- ══ NN Name ══ -->` only between `<body>`'s top-level children.
- **Section indexing & zero TOC drift**
  - JS uses `// ══ NN Name ════`, CSS `/* ══ NN Name ══ */`, HTML `<!-- ══ NN Name ══ -->`. Every JS section banner must appear in **exact file order** in the contents list immediately after `'use strict';`. Inserting between two sections takes a letter (`12a`).
- **In-file modularity & lifecycle bus (no flat global soup)**
  - Encapsulate self-contained subsystems (`BioScene`, `PPTX`, `PDF`, `Cutout`, `Ketcher`, `FigKit`, `Recovery`, `CodeInspector`, `Gradient`) in frozen IIFEs (`const Subsys = (() => { ... return Object.freeze({ ... }); })();`) so private state and helpers stay off the top-level lexical scope.
  - **Never** write `if (typeof internalFn === 'function') internalFn()` to couple sections inside `app.html`. Cross-cutting notifications (`doc:committed`, `doc:loaded`, `lang:changed`, `theme:changed`, `drag:cancelled`, `tab:switched`) must flow through a central lifecycle bus (`SG.on` / `SG.emit`) declared in `00 State` so core sections (`04 Undo`, `07 View`, `18 Pointer`) never import upper-layer UI features.
- **Function size ceiling & naming clarity**
  - Target `≤ 80` lines per function and treat **120–150 lines as a hard ceiling**. Decompose compilers, parsers, importers and request orchestrators into small, pure pipeline stages (`normalize` → `layout` → `route` → `render`).
  - Use self-explanatory `camelCase` identifiers for new and touched state/functions (`activeDrag`, `mmPerUnit`, `bumpStructVersion`), `UPPER_SNAKE_CASE` for immutable constants, and avoid adding new 1–2 letter globals. Do not rename untouched legacy globals gratuitously unless scheduled in a dedicated refactor pass.
- **Explicit data contracts & static data separation**
  - Check new shared names for collisions. Declare shared state at the head of its section before any startup use.
    Keep unrelated legacy code unchanged. Preserve exact node positions in SVG, XML, undo and rich text operations.
  - Document non-trivial state shapes (drag sessions, undo steps, DisplayProxy records, BioScene plans, codec ASTs) at the top of their section with concise **JSDoc `@typedef`** blocks, and add short `// ──` architectural rationale comments explaining invariants (such as byte-identical serialization of untouched SVG nodes), never line-by-line narration.
  - Keep plain constant data in `01a Data` or declarative `<script type="application/json" id="...">` / `<template>` blocks rather than embedding multi-hundred-line literals inside procedural functions.
- **No silent error swallowing**
  - Storage and theme helpers run in the head before first paint. Use `lsRemove` for preference deletion.
    `sgDebug` logs operation and error names only when `localStorage.sgDebug === '1'`. Keep document content,
    credentials and provider responses out of diagnostics.
  - Never add bare empty `catch {}` or `catch (_) {}`. Route expected storage/sandbox probes through dedicated helpers (`ls()`, `safeMatchMedia()`), and either handle errors explicitly, route diagnostics to a gated debug logger, or include a brief inline comment inside `catch` stating which specific exception is intentionally ignored (`catch (_) { /* cross-origin iframe probe */ }`).
- **UI/UX & visual invariants**
  - Segmented controls (`.seg`, `#mNew .nd-or`, `#mExp .ex-seg`, `#mCode>header .seg`, `#mMm .seg`) use the recessed `--seg` track (`inset 0 0 0 1px var(--btnb)`) with blue accent active pill (`--on` / `--onac` / `inset 0 0 0 1px var(--onb)`, `background-image:none` on hover), never grey-on-grey (`--btnh` + `--btn`, which inverts contrast in dark mode). Keep monochrome icon SVGs 1:1 pixel-aligned with their `viewBox`.
  - **Standing UI/UX standard** (user preference, 8 Dec 2026): unless the user specifies otherwise, design every new or redesigned interface at a **professional, compact desktop-tool level** (Affinity Designer / Illustrator / Photoshop / Figma caliber — interactive proofing viewports with zoom/pan/backdrop controls, structured property inspectors, domain presets, real-time preflight/telemetry feedback, balanced baseline alignment, zero decorative bloat). Prefer **compact, high-density** proportions by default (tighter modal footprints, slim headers/footers/HUDs, crisp compact controls, minimal dead whitespace, fitting cleanly without unnecessary scrollbars). Never use trailing ellipses (`…` or `...`) in newly written UI copy (menus, buttons, options, status texts, or replies).

## Performance and rendering traps (all measured, see CLAUDE.md › Speed)

- Never spread or `for…of` a big `children` collection inside a loop that also mutates the DOM: its length is recounted every time (this made Ungroup all quadratic). Walk siblings with `fk(f,p)`.
- Never put an inherited custom property on `#mStage` or above the drawing; changing one restyles every element.
- Never put `will-change` or another compositing trigger permanently inside `#mStage` (Safari blurs the drawing when zoomed).
- `:where(...)` has zero specificity and loses to the app's own `input,select{font:inherit}`; write the plain selector when the rule must win.
- Hot paths must not `querySelector` document-wide (the drawing precedes the panels in the DOM); use `qa()`, `MENUS`, `#mTools`, `#mFS`.

## Interface text, Chinese, fonts

- English is the source language. Chinese comes only through the `ZH` map in `01b Language`, keyed by the exact trimmed English string; changing an English UI string without updating its `ZH` key leaves it English in Chinese mode.
- `lgDom()` swaps text and `title`/`placeholder`/`aria-label` once and keeps originals, so switching back is exact. `LGX` lists what is skipped (drawings, chats, Layers rows, tabs, user text).
- Keep ASCII shortcut forms like `(Ctrl+X)` in Chinese titles; the command palette parses shortcuts from them.
- The README and the cover page stay English only.
- The interface fonts are embedded: `UI Sans` (Inter) for Latin, `UI SC` (Noto Sans SC) for Chinese, inlined as base64 between `/* fonts:start */` and `/* fonts:end */` in `app.html`, written by `fonts/build-fonts.py`, which scans `app.html` for the characters to keep (701 CJK ideographs plus CJK punctuation ranges, and every symbol the two source fonts have). Add new interface copy, then rerun the script.
- `#mStage` resets the font, so canvas text, SVG files and exports are never affected by interface fonts. Never rely on the interface stack for anything that is exported.
- The interface fonts are fixed: the embedded `UI Sans` / `UI SC` (the View › Language font menus were removed in v1.11.4). A saved `sgUiEn` or `sgUiZh` is deleted at startup.

## Versioning and release

- MAJOR.MINOR.PATCH: PATCH for fixes, wording and styling that leave how people work unchanged; MINOR for new features or a changed way of working (a What's new card means MINOR); MAJOR only when files, settings or the plugin saved before stop working. A release takes the highest level among its changes.
- The version string appears in exactly four places: `app.html` head comment and the `#mBrand` `title`; `index.html` head comment and the footer.
- The What's new card is data: `WNS` in `01a Data`, newest first, one entry per minor version (`v:'X.Y'`, no `v` prefix, so the release grep still counts 2). The card shows the newest entry not newer than `#mBrand`, so a new entry can land before its release and lights up when the version is bumped. Show only the current entry. Keep the Release notes link and omit the list of earlier versions. For each MINOR release add a new entry at the top (chip, lead, four rows, optional `note` and `also`) and add its Chinese to `ZH` word for word; then run `fonts/build-fonts.py`. Clicking the logo (`#mBrand`) or the palette's What's new reopens it.
- The card belongs to its minor version: **never edit `WN` or its hero for a PATCH**. If the card must change soon after its minor release (v1.9.0's did on 17 Nov 2026), ask the user first — the clean fix is to fold it into that same version (delete the release and tag, re-tag the corrected commit, move `release` forward, re-publish), not to ship a patch carrying a new card.
- When you redraw the What's new hero (`#mWnG`), check that the chip (`#mWnC`, top left) still clears the picture: the hero's height must leave a visible gap under the chip, as v1.7's 104 px grid does. v1.8.0 first shipped a 118 px layout picture whose frame ran 8.8 px up under "NEW · YOUR OWN LAYOUT" (the user caught it, 16 Nov 2026); it was cut back to 104 px. Before release, screenshot `#mWn` in EN and ZH, dark and light, and measure the chip's bottom against the hero's top (≥ 4 px), at 1100 px and at the small-screen width.
- The hero must be an animation, not a static picture (the user's standing preference, 17 Nov 2026: "卡片能不能和以前有个版本一个动态的"). It should show the feature working in a small loop: v1.3's number fields blinked a caret and slid a drag handle, v1.10's paper card walks the selection ring through the swatches while the page beside takes each colour (`wnPs`/`wnPp`, 6.5 s cycle, per-element `animation-delay` phases — beware: keyframe percentages are of the whole cycle, not of a phase). CSS keyframes only, add every moving part to the `prefers-reduced-motion:reduce` block with a sensible static fallback, and verify the loop against the DOM timeline (ring and effect in step) plus pixel checks per phase. Screenshots of an animated card must be synced to a chosen phase via the animation's `currentTime`, never taken at a random moment.
- Release order: bump, rebuild the plugin, syntax-check, commit to `main`, `git tag -a vX.Y.Z`, push the tag, `git push origin main:release`, then `gh release create vX.Y.Z app_vX.Y.Z.html svguest_vX.Y.Z.plugin`. Tag before `gh release create`, or gh makes its own tag.
- Release assets carry the version, the repo files don't: in the repo keep `app.html` and `svguest.plugin` as they are; for `gh release create` copy them to `app_vX.Y.Z.html` and `svguest_vX.Y.Z.plugin` (e.g. `app_v1.8.0.html`, `svguest_v1.8.0.plugin`; the user's rule, 16 Nov 2026) and name those in the release notes.
- **Never delete the `release` branch** — it is the source of both sites. Work branches (`claude/…`, `codex/…`) may be deleted.
- After a MINOR release the user wants two images, both dark: the What's new card alone in English (`whatsnew-en-dark.png`, 1100×820 at DPR 2, `omitBackground`), and a Chinese long-form page rendered as JPEG (820 CSS px at DPR 2, `svguest-X.Y-<feature>-dark.jpg`). Details in CLAUDE.md › Release images.
- `.gitattributes` marks `.claude` and `CLAUDE.md` as `export-ignore`; add `AGENTS.md` there too.

## Rules that are easy to break

- No dependencies, no CDN, no frameworks, no build files and no extra folders. The app must work offline as a static file.
- Nothing is uploaded; only what the user sends to SVG Chat leaves the computer. Do not add analytics.
- Commit and push straight to `main`; do not create branches or PRs unless asked.
- `app.html` is the product and `svguest.plugin` carries a copy of it — a change to one without the other is a bug.
- Every claim on the cover page and in the README must match what the app actually does.
- Keep the README short: title image, quote, description ending "Nothing is uploaded.", the Live line, the TBtools note, svgcase, The name, Using others' graphics.
- Do not bring back features that were removed at the user's request (Watermark check, edit record, Modern look, celebration animation, plugin-only free AI trial `svguest-gift.js`); their reasons are in CLAUDE.md. Do not add migration code for the old minisvg `msb` prefix either.

## Preferences in localStorage (name → meaning)

`sgTheme`, `sgRulers`, `sgGrid`, `sgTouch`, `sgRecent`, `sgLayout` and `sgFloat` (v1.8; they replaced `sgShut`, `sgProps` and `sgChat`, migrated once), `sgChatList`, `sgAuto`, `sgDocs`, `sgDocCrash`, `sgFkTpl`, `sgFkPal`, `sgFkSeen`, `sgFkMore`, `sgSeen`, `sgCpRec`, `sgCpPal`, `sgCpMd`, `sgLangNote`, `sgLang`, `sgLib*`, `sgKetSrc`, `sgKetUrl`, `sgDraw`, `sgVis`, `sgThink`, `sgThinkR`, `sg<Ds>{Key,Ep}`. IndexedDB: `sgDocs`, `sgChats`, `sgLib`, `sgDir`, `sgKet`. Full meanings in CLAUDE.md › Preferences.
