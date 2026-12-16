---
name: svguest-mech-graph
description: Lay out native SVG mechanisms and technical workflows with editable labels, clear ports and verifiable spatial constraints for svguest.
license: MIT
---
<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Jieqiang He (svguest). Clean-room specification authored from public journal guidelines and library APIs; inspired by K-Dense-AI/scientific-agent-skills (MIT), Yuan1z0825/nature-skills (Apache-2.0), TingxiYu/academic-figure-skill (Apache-2.0/MIT), and yizhiyanhua-ai/fireworks-tech-graph (MIT). No endorsement by upstream authors or journal publishers is implied. -->

# Build the diagram from its relationships

List supplied entities, compartments and directed relationships. Keep inference distinct from observation. Use only verified svgcase IDs and provide native vector fallback geometry for standalone viewing.

## Page and layers

Set 89, 120 or 183 mm width unless a target box is given. For W by H mm use a viewBox of 0 0 (W*10) (H*10). Each millimetre spans 10 units. One point spans 3.528 units. Use Arial at 20–28 units (about 5.5–8 pt) and 1.76 units for a 0.5 pt rule. Keep text as text or tspan. Exclude foreignObject, embedded rasters, outlined letters, title banners, external resources and scripts.

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="120mm" height="78mm" viewBox="0 0 1200 780" font-family="Arial" font-size="22">
  <defs/>
  <g id="zones"/>
  <g id="edges" fill="none"/>
  <g id="nodes"/>
  <g id="labels" fill="#141413"/>
</svg>
```

Use unique IDs. Optional `data-slot` labels identify replacement sites. Use `data-svgcase-ref="verified-id"` only with a confirmed catalog match and hydrate before final export.

## Layout pass

1. Estimate each line with 0.58 × font size per Latin character and 1.05 × font size per CJK character. Measure again in the target font. Reserve 14 units on each side and 8 above and below. For ovals start with rx ≥ 0.65 × text width + 16. Check both extreme chords of the label or use a rounded capsule with rx 18. Place long subtitles outside.
2. Leave at least 24 units between independent siblings. Place binding partners in contact or up to 6 units apart. Put each process in its supported compartment. Use open boundaries, unboxed metabolites and subtle tonal proteins. Dock locus readers directly on their targets.
3. For workflows use aligned cards and side ports. Route orthogonal segments around every unrelated node, rounding turns with Q at radius 8–12. For reactions use tangent Q or C curves. Set marker reference points at the arrow tip and leave a 2–8 unit gap before the target rim.
4. Render at final size. Trace each edge, check its direction and ensure its shaft and head clear every unrelated object and label. Check the page margins, colour contrast, scientific names, units and text editability. Deliver a self-contained SVG.

<!--
MIT License

Copyright (c) 2026 Jieqiang He

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
-->
