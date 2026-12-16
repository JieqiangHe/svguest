# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Jieqiang He (svguest). Clean-room specification authored from public journal guidelines and library APIs; inspired by K-Dense-AI/scientific-agent-skills (MIT), Yuan1z0825/nature-skills (Apache-2.0), TingxiYu/academic-figure-skill (Apache-2.0/MIT), and yizhiyanhua-ai/fireworks-tech-graph (MIT). No endorsement by upstream authors or journal publishers is implied.
"""Write a namespaced SVG to stdout. Pass an input filename and optional unique panel ID."""
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

if len(sys.argv) not in (2, 3):
    sys.exit("usage: python3 clean_svg.py input.svg [panel_id]")
src = Path(sys.argv[1])
name = sys.argv[2] if len(sys.argv) == 3 else src.stem
code = 0
for byte in name.encode():
    code = (code * 131 + byte) & 0xffffffff
prefix = "p" + re.sub("[^a-zA-Z0-9]", "", name)[:6] + f"_{code:08x}_"
ET.register_namespace("", "http://www.w3.org/2000/svg")
ET.register_namespace("xlink", "http://www.w3.org/1999/xlink")
root = ET.parse(src).getroot()
ids = {e.get("id"): prefix + e.get("id") for e in root.iter() if e.get("id")}
paints = "fill stroke stroke-width opacity fill-opacity stroke-opacity font-family font-size".split()

def links(value):
    return re.sub(r"""url\(\s*(['"]?)#([^\s'")]+)\1\s*\)""",
                  lambda m: "url(#" + ids[m[2]] + ")" if m[2] in ids else m[0], value)

for p in root.iter():
    for c in list(p):
        if c.tag.split("}")[-1] == "metadata":
            p.remove(c)
    if p.get("id"):
        p.set("id", ids[p.get("id")])
    for key in ("textLength", "lengthAdjust"):
        p.attrib.pop(key, None)
    for k, v in list(p.items()):
        if k.split("}")[-1] == "href" and v.startswith("#") and v[1:] in ids:
            p.set(k, "#" + ids[v[1:]])
        elif "url(" in v:
            p.set(k, links(v))
    if p.tag.split("}")[-1] == "style" and p.text:
        p.text = re.sub(r"#[\w-]+(?=[^{}]*\{)", lambda m: "#" + ids.get(m[0][1:], m[0][1:]), links(p.text))
    keep = []
    for part in re.split(r";(?![^()]*\))", p.attrib.pop("style", "")):
        key, _, value = part.partition(":")
        if key.strip() in paints and value.strip() and "!important" not in value:
            p.set(key.strip(), value.strip())
        elif part.strip():
            keep.append(part)
    if keep:
        p.set("style", ";".join(keep))
ET.ElementTree(root).write(sys.stdout.buffer, encoding="utf-8", xml_declaration=True)
