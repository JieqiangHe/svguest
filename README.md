<h1>
  <picture><source media="(prefers-color-scheme: dark)" srcset="asset/logo-dark.svg"><img src="asset/logo.svg" alt="svguest" height="40"></picture>
</h1>

> I once paid for Adobe, then fell for open-source Inkscape, but at heart I've always loved lightweight tools, ideally ones that run right in the browser; now that AI is here, we can hand-craft the manual parts of our workflows exactly the way we want.

A tiny SVG editor for scientific figures, in one HTML file. Open a figure from ggplot2, Inkscape, Adobe Illustrator or PowerPoint in your browser or in TBtools. Edit labels, match colors across plots and arrange panels with **FigKit**.

**Live: https://www.svguest.online**

Open the [web editor](https://www.svguest.online/app.html) or download the [latest HTML file](https://github.com/JieqiangHe/svguest/releases/latest) for offline use. The built-in viewers in VS Code and RStudio may also work (untested).

Choose a drawing tool in the top bar and click **Insert** when you're done. Double-click the drawing to edit it again, even after saving and reopening the SVG.

| Tool | What you can draw | Offline setup |
| --- | --- | --- |
| [Ketcher](https://ketcher.svguest.online/) | Chemical structures, reactions, DNA, RNA and peptides | [Download the plugin](https://github.com/JieqiangHe/svguest_ketcher/releases/latest/download/svguest_ketcher.plugin.js), then choose **Offline → Import file**. |
| [Excalidraw](https://excalidraw.svguest.online/) | Hand-drawn diagrams, flowcharts and experimental workflows | Choose **Offline → Install offline** or [download the plugin](https://excalidraw.svguest.online/svguest_excalidraw.plugin.js) and use **Import file**. |

**Recover a draft.** Choose **Review drafts** at startup. If you dismiss the reminder, your drafts are still available under **File → Recovery Center** in the same browser on the same site.

[TBtools-II](https://github.com/CJ-Chen/TBtools-II) users can use `svguest.plugin` directly. Inside TBtools, SVG Chat can use TBtools' model for free, without an API key, or your own paid ChatGPT plan (Sign in with ChatGPT).

File parsing and manual editing run locally. External resources can trigger network requests. Depending on the mode, SVG Chat may automatically send a selection, a figure summary or SVG along with messages and attachments. A separate vision provider may receive images and the drawing provider may receive their descriptions. Connection relay is enabled by default. After a direct connection fails, www.svguest.online may forward the request body and API key to supported providers and reuse that route. To disable it, uncheck **Allow connection relay** in **Models and keys**.

<h2>
  <a href="https://github.com/JieqiangHe/svgcase"><picture><source media="(prefers-color-scheme: dark)" srcset="asset/svgcase-lockup-dark.svg"><img src="asset/svgcase-lockup.svg" alt="svgcase" height="26"></picture></a>
</h2>

The companion scientific vector library for svguest ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Each element is a standalone **Mineral Plate** SVG with named, editable parts in grayscale and color editions — browse it directly inside svguest, or let SVG Chat search and insert elements via MCP.

**Catalog: https://svgcase.svguest.online** · [GitHub](https://github.com/JieqiangHe/svgcase)

## The name

“Another roof, another proof.” Paul Erdős (1913–1996) travelled with a suitcase, staying with fellow mathematicians and working on proofs together. svguest borrows that spirit, and its logo: a small guest with a briefcase that moves in for a while, as a tab in your browser or a plugin in TBtools, and works on your figures with you.

[Watch the story (0:30)](https://www.svguest.online/asset/story.mp4)

## Using others' graphics

Do not use or trace figures from BioRender, Figdraw, icon sites, papers or textbooks and publish them as your own; when you use others' graphics, follow their license, credit the source, and obtain permission where required.

## Acknowledgements

<p align="left">Thanks to <a href="https://github.com/CJ-Chen/TBtools-II">TBtools-II</a> and its author, Chengjie Chen (<a href="https://github.com/CJ-Chen">@CJ-Chen</a>), for hosting svguest as a plugin and for opening TBtools' model to SVG Chat, and to <a href="https://bioanno.com/index">BioAnno</a> for its support.</p>

Thanks to the maintainers of scientific-agent-skills, nature-skills, academic-figure-skill and fireworks-tech-graph for inspiring the publication checks and layout rules in svguest.

## Similar software

You may also like these open-source vector editors:

- [VectorCraft](https://github.com/storytold/vectorcraft) — an open-source vector illustration app by the ArtCraft team, for desktop and the web.
- [Vector Studio](https://ves.puter.com/) — a browser-based vector editor from the [Everything project](https://github.com/HeyPuter/everything/tree/main/src/vector-studio).

### Linked images and AI changes

Opening or inserting an SVG asks before loading external SVG `image` links. Cancel keeps each URL in `data-sg-linked-image` and shows a crossed placeholder. Long lists and unsupported URLs stay blocked. Use **Blocked images** or **Linked images** in the status bar to inspect each link, allow HTTP(S) for this document, stop future loads, or embed a local PNG, JPEG, GIF or WebP. Blocking cannot undo a request already sent. Saved blocked links stay inactive on reopening. Allowed links may load in other viewers and require a fresh decision here. Fonts, stylesheets and other SVG resources can still use the network.

AI selection patches use the original request scope. Shared definitions are read-only in selection mode. Resend after editing the document. The editor asks before deleting or replacing at least 85% of original leaves in scope, counting each once and counting shrinking replacements as removal of the old subtree. For BioScene, omitted or unknown compartments are matched to an existing or open zone in the same panel when possible, and legacy compartment names and supported relation aliases are normalized.
