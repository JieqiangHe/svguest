---
name: svguest-data-plot
description: Prepare editable statistical SVG panels in Python or R for assembly in svguest. Use for plots, legends, heat maps and journal layout.
license: MIT
---
<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Jieqiang He (svguest). Clean-room specification authored from public journal guidelines and library APIs; inspired by K-Dense-AI/scientific-agent-skills (MIT), Yuan1z0825/nature-skills (Apache-2.0), TingxiYu/academic-figure-skill (Apache-2.0/MIT), and yizhiyanhua-ai/fireworks-tech-graph (MIT). No endorsement by upstream authors or journal publishers is implied. -->

# Export an editable data panel

Use supplied observations and units. Ask for missing data before plotting. Keep the plotting source and SVG together. Never substitute invented points or rasterize a dense layer without permission.

| Placement | Width | Inches |
|---|---:|---:|
| Single column | 89 mm | 3.50 |
| 1.5-column | 120 mm | 4.72 |
| Double column | 183 mm | 7.20 |

Use the requested final width, allow room for labels and keep page height within 230 mm unless the submission instructions differ. Use Arial, 8 pt bold panel letters, 6.5–7 pt axis titles and 5.5–6 pt ticks. Match the legend to ticks. Set units once per axis.

## Python

Apply after any seaborn theme. Change the panel identifier for each file. Use vector artists throughout and save with the original margins. Tight cropping changes the physical size.

```python
import matplotlib as mpl
import matplotlib.pyplot as plt
panel_id, w_mm, h_mm = "panel_a", 89, 62
mpl.rcParams.update({
    "svg.fonttype": "none", "svg.hashsalt": panel_id,
    "font.family": "sans-serif", "font.sans-serif": ["Arial", "Helvetica"],
    "font.size": 6, "axes.labelsize": 7, "axes.edgecolor": "#141413",
    "axes.linewidth": 0.5, "axes.grid": False, "axes.spines.top": False,
    "axes.spines.right": False, "xtick.major.width": 0.5, "ytick.major.width": 0.5,
    "xtick.direction": "out", "ytick.direction": "out",
})
fig, ax = plt.subplots(figsize=(w_mm / 25.4, h_mm / 25.4), layout="constrained")
# Add the requested series to ax with explicit colours.
fig.savefig(panel_id + ".svg", format="svg")
```

## R

Use svglite instead of Cairo `svg()` to keep labels as text. Turn off fixed text sizing to omit `textLength`. Apply the theme to each ggplot2 panel or with `&` to a patchwork layout.

```r
library(ggplot2)
w_mm <- 89
h_mm <- 62
file <- "panel_b.svg"
rule <- element_line(colour = "#141413", linewidth = 0.5 * 25.4 / 72)
style <- theme_classic(base_family = "Arial", base_size = 6) +
  theme(axis.line = rule, axis.ticks = rule, axis.title = element_text(size = 7),
        axis.text = element_text(size = 6), plot.tag = element_text(size = 8, face = "bold"),
        panel.grid = element_blank(), panel.background = element_blank())
svglite::svglite(file, width = w_mm / 25.4, height = h_mm / 25.4,
                 system_fonts = list(sans = "Arial"), fix_text_size = FALSE)
print(p + style)
dev.off()
```

Replace the print call for ComplexHeatmap with `ComplexHeatmap::draw(ht)` after setting `use_raster = FALSE` and Arial text in the heatmap constructor.

## Series colours

Use a named vector in a stable series order across panels. Pair hue with shapes or dashes and check colour vision and grayscale. Avoid untreated tab10 (#1f77b4 #ff7f0e #2ca02c #d62728 #9467bd), default discrete hues (#f8766d #00ba38 #619cff #00bfc4 #c77cff), primary RGB (#ff0000 #00ff00 #0000ff), fluorescent secondaries and grey #ebebeb panels.

```r
okabe_ito <- c("#E69F00","#56B4E9","#009E73","#F0E442","#0072B2","#D55E00","#CC79A7","#000000")
journal_npg <- c("#E64B35","#4DBBD5","#00A087","#3C5488","#F39B7F","#8491B4","#91D1C2","#DC0000")
journal_lancet <- c("#00468B","#ED0000","#42B540","#0099B4","#925E9F","#FDAF91","#AD002A","#ADB6B6")
svguest_mineral_plate <- c("#9CCF9F","#B6A6DE","#F0B062","#8EC2DE","#E79480","#D8A3BE")
```

Inspect the exported XML for editable `<text>`, missing glyphs, raster `<image>` and clipping. For ordinary panel exports, if the companion script is installed, run `python3 scripts/clean_svg.py panel_b.svg B > B.clean.svg`. Use a distinct panel ID per import. Compare the rendering before merging, especially for documents with custom CSS. Never redirect onto the input file.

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
