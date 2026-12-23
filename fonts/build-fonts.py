#!/usr/bin/env python3
"""Build the interface's embedded fonts for svguest (app.html).

Two open-licensed Regular fonts (SIL OFL 1.1), subset to what the interface
needs and inlined as base64 woff2 between the /* fonts:start */ … /* fonts:end */
markers in ../app.html, so the single-file app (and the TBtools plugin staged
from it) renders the same UI on every platform. Canvas text, drawings and
exports are never affected (#mStage resets the font).

  English  Inter 4.1                → family "UI Sans": ASCII, Latin-1,
                                  dashes/quotes, arrows, × ° ‰ ⌘ ⇧ ⌥, plus every
                                  other symbol in app.html the font has (▾ › ✓ …),
                                  found by the scan below. The tnum feature is
                                  kept so digits line up (font-variant-numeric:
                                  tabular-nums on number fields).
  Chinese  Noto Sans SC 2.004    → family "UI SC": every CJK ideograph found in
                                  app.html (the ZH map) + CJK punctuation ranges
                                  U+3000-303F and U+FF00-FFEF + symbols only it
                                  has (⇄). What neither source has (↻, ✎) stays
                                  system.

Run after changing interface copy:  python3 fonts/build-fonts.py
Sources are downloaded once into fonts/src/ (gitignored); reruns are offline.
"""
import base64, os, re, subprocess, sys, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
APP = os.path.join(ROOT, "app.html")
SRC = os.path.join(HERE, "src")

INTER_URL = "https://github.com/rsms/inter/releases/download/v4.1/Inter-4.1.zip"
INTER_TTF = "extras/ttf/Inter-Regular.ttf"  # inside the zip; its LICENSE.txt → OFL-Inter.txt
NO_URL = "https://github.com/notofonts/noto-cjk/raw/Sans2.004/Sans/SubsetOTF/SC/NotoSansSC-Regular.otf"
NO_OF = "https://raw.githubusercontent.com/notofonts/noto-cjk/Sans2.004/LICENSE"

EN_UNI = "U+0020-007E,U+00A0-00FF,U+2013-2026,U+2190-2195,U+00D7,U+2318,U+2325,U+21E7"
PUNCT = "U+3000-303F,U+FF00-FFEF"
START, END = "/* fonts:start */", "/* fonts:end */"
# Inter keeps tnum (tabular digits; the UI sets font-variant-numeric) and the
# shaping basics; Noto needs no features. Hinting, glyph names and spare name
# records are dropped everywhere; woff2 output.
EN_FLAGS = ["--layout-features=tnum,kern,ccmp,locl,mark,mkmk", "--no-hinting", "--no-glyph-names",
            "--desubroutinize", "--no-notdef-outline", "--name-IDs=1,2,4,6", "--flavor=woff2"]
ZH_FLAGS = ["--layout-features=", "--no-hinting", "--no-glyph-names", "--desubroutinize",
            "--no-notdef-outline", "--name-IDs=1,2,4,6", "--flavor=woff2"]


def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    print(f"downloading {url}")
    with urllib.request.urlopen(url) as r, open(path + ".part", "wb") as f:
        f.write(r.read())
    os.replace(path + ".part", path)
    return path


def subset(ttf, unicodes, out, flags):
    cmd = [sys.executable, "-m", "fontTools.subset", ttf, f"--unicodes={unicodes}",
           f"--output-file={out}"] + flags
    subprocess.run(cmd, check=True)
    from fontTools.ttLib import TTFont
    n = len(TTFont(out).getGlyphOrder()) - 1  # minus .notdef
    kb = os.path.getsize(out) / 1024
    print(f"{os.path.basename(out):34s} {n:4d} glyphs  {kb:6.1f} KB")
    return out


def unicode_set(chars):
    return ",".join(f"U+{ord(c):04X}" for c in sorted(set(chars)))


def strip_js_comments(src):
    out = []
    i = 0
    n = len(src)
    prev = ""
    while i < n:
        ch = src[i]
        if ch in ("'", '"', "`"):
            q = ch
            out.append(ch)
            i += 1
            while i < n:
                c = src[i]
                out.append(c)
                i += 1
                if c == "\\" and i < n:
                    out.append(src[i])
                    i += 1
                elif c == q:
                    break
            prev = "v"
        elif ch == "/" and i + 1 < n and src[i + 1] == "/":
            i += 2
            while i < n and src[i] != "\n":
                i += 1
        elif ch == "/" and i + 1 < n and src[i + 1] == "*":
            i += 2
            while i + 1 < n and not (src[i] == "*" and src[i + 1] == "/"):
                i += 1
            i = min(n, i + 2)
        elif ch == "/" and prev in ("", "o"):
            out.append(ch)
            i += 1
            in_cls = False
            while i < n:
                c = src[i]
                out.append(c)
                i += 1
                if c == "\\" and i < n:
                    out.append(src[i])
                    i += 1
                elif c == "[":
                    in_cls = True
                elif c == "]":
                    in_cls = False
                elif c == "/" and not in_cls:
                    break
                elif c == "\n":
                    break
            prev = "v"
        else:
            out.append(ch)
            if not ch.isspace():
                if ch in "([,;:!?&|+{}=~^%*-<>":
                    prev = "o"
                elif ch.isalnum() or ch in "$_)]":
                    prev = "v"
            i += 1
    return "".join(out)


def strip_css_comments(src):
    out = []
    i = 0
    n = len(src)
    while i < n:
        ch = src[i]
        if ch in ("'", '"'):
            q = ch
            out.append(ch)
            i += 1
            while i < n:
                c = src[i]
                out.append(c)
                i += 1
                if c == "\\" and i < n:
                    out.append(src[i])
                    i += 1
                elif c == q:
                    break
        elif ch == "/" and i + 1 < n and src[i + 1] == "*":
            i += 2
            while i + 1 < n and not (src[i] == "*" and src[i + 1] == "/"):
                i += 1
            i = min(n, i + 2)
        else:
            out.append(ch)
            i += 1
    return "".join(out)


def strip_comments(html):
    body = re.sub(re.escape(START) + r".*?" + re.escape(END), "", html, flags=re.S)
    parts = re.split(r"(<script\b[^>]*>[\s\S]*?</script>|<style\b[^>]*>[\s\S]*?</style>)", body, flags=re.I)
    out = []
    for p in parts:
        if p.lower().startswith("<script"):
            m = re.match(r"(<script\b[^>]*>)([\s\S]*?)(</script>)", p, flags=re.I)
            out.append(m.group(1) + strip_js_comments(m.group(2)) + m.group(3) if m else p)
        elif p.lower().startswith("<style"):
            m = re.match(r"(<style\b[^>]*>)([\s\S]*?)(</style>)", p, flags=re.I)
            out.append(m.group(1) + strip_css_comments(m.group(2)) + m.group(3) if m else p)
        else:
            out.append(re.sub(r"<!--[\s\S]*?-->", "", p))
    return "".join(out)


def main():
    os.makedirs(SRC, exist_ok=True)
    zip_path = os.path.join(SRC, "Inter-4.1.zip")
    fetch(INTER_URL, zip_path)
    with zipfile.ZipFile(zip_path) as z:
        data = z.read(INTER_TTF)
    en = os.path.join(SRC, "Inter-Regular.ttf")
    open(en, "wb").write(data)
    ofl = os.path.join(HERE, "OFL-Inter.txt")
    if not os.path.exists(ofl):
        with zipfile.ZipFile(zip_path) as z:
            open(ofl, "wb").write(z.read("LICENSE.txt"))
    no = fetch(NO_URL, os.path.join(SRC, "NotoSansSC-Regular.otf"))
    fetch(NO_OF, os.path.join(HERE, "OFL-NotoSansSC.txt"))  # committed; downloads only if missing

    html = open(APP, encoding="utf-8").read()
    body = strip_comments(html)
    cjk = sorted({c for c in body if 0x3400 <= ord(c) <= 0x9FFF})
    if not cjk:
        sys.exit("no CJK characters found in app.html?")
    from fontTools.ttLib import TTFont
    enmap, nomap = TTFont(en).getBestCmap(), TTFont(no).getBestCmap()
    base = set(chr(c) for r in EN_UNI.split(",") for c in range(int(r[2:6], 16), int(r[7:13] or r[2:6], 16) + 1))
    sym = {c for c in body if ord(c) > 127 and c not in base and not (0x3400 <= ord(c) <= 0x9FFF)
           and not (0x3000 <= ord(c) <= 0x303F) and not (0xFF00 <= ord(c) <= 0xFFEF)}
    en_syms = sorted(c for c in sym if ord(c) in enmap)
    zh_syms = sorted(c for c in sym if ord(c) not in enmap and ord(c) in nomap)
    neither = "".join(c for c in sorted(sym) if c not in en_syms and c not in zh_syms)
    print(f"app.html: {len(cjk)} CJK ideographs + {PUNCT} + {len(en_syms)}/{len(zh_syms)} symbols (Inter/Noto)")
    if neither:
        print(f"falls to the system font (in neither source): {' '.join(f'{c} U+{ord(c):04X}' for c in neither)}")

    en = subset(en, EN_UNI + "," + unicode_set(en_syms), os.path.join(HERE, "ui-sans.woff2"), EN_FLAGS)
    zh = subset(no, unicode_set(cjk) + "," + PUNCT + "," + unicode_set(zh_syms), os.path.join(HERE, "ui-sc.woff2"), ZH_FLAGS)

    b64 = lambda p: base64.b64encode(open(p, "rb").read()).decode()
    block = (
        f'{START}\n'
        f'@font-face{{font-family:"UI Sans";src:url(data:font/woff2;base64,{b64(en)}) format("woff2");font-display:swap}}\n'
        f'@font-face{{font-family:"UI SC";src:url(data:font/woff2;base64,{b64(zh)}) format("woff2");font-display:swap}}\n'
        f'{END}')
    if START not in html or END not in html:
        sys.exit(f"markers {START} … {END} not found in app.html")
    new = re.sub(re.escape(START) + r".*?" + re.escape(END),
                 lambda m: block, html, count=1, flags=re.S)
    open(APP, "w", encoding="utf-8").write(new)
    print(f"app.html: {len(html)/1024:.0f} KB → {len(new)/1024:.0f} KB")


if __name__ == "__main__":
    main()
