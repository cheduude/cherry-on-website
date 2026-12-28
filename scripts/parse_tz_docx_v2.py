import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

p = Path(r"C:\Users\ched\Downloads\10.11.2026(1).docx")
out_dir = Path("scripts/tz-2026-11-10-v2-media")
out_dir.mkdir(parents=True, exist_ok=True)

with zipfile.ZipFile(p) as z:
    media = sorted(n for n in z.namelist() if n.startswith("word/media/"))
    print("media:", len(media))
    for name in media:
        (out_dir / Path(name).name).write_bytes(z.read(name))
        print(" ", Path(name).name, len(z.read(name)))
    xml = z.read("word/document.xml")

print("lastRenderedPageBreak", xml.count(b"lastRenderedPageBreak"))
print("w:br page", len(re.findall(br'w:type="page"', xml)))

root = ET.fromstring(xml)
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
page = 1
out = [f"===== PAGE {page} ====="]
for p_el in root.iter(W + "p"):
    texts = []
    for el in p_el.iter():
        if el.tag == W + "lastRenderedPageBreak":
            if texts:
                line = "".join(texts).strip()
                if line:
                    out.append(line)
                texts = []
            page += 1
            out.append(f"\n===== PAGE {page} =====")
        elif el.tag == W + "drawing":
            # try to find image rId / embed
            out.append("[IMAGE]")
        elif el.tag == W + "t" and el.text:
            texts.append(el.text)
        elif el.tag == W + "tab":
            texts.append("\t")
    line = "".join(texts).strip()
    if line:
        out.append(line)

print("pages approx", page)
text_path = Path("scripts/tz-2026-11-10-v2-text.txt")
text_path.write_text("\n".join(out), encoding="utf-8")
print("wrote", text_path)
print("\n".join(out))
