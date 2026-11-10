import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

p = Path(r"C:\Users\ched\Downloads\10.11.2026.docx")
with zipfile.ZipFile(p) as z:
    media = [n for n in z.namelist() if n.startswith("word/media/")]
    print("media:", len(media), media[:20])
    xml = z.read("word/document.xml")
    # extract images for later if needed
    out_dir = Path("scripts/tz-2026-11-10-media")
    out_dir.mkdir(parents=True, exist_ok=True)
    for name in media:
        data = z.read(name)
        (out_dir / Path(name).name).write_bytes(data)

print("lastRenderedPageBreak", xml.count(b"lastRenderedPageBreak"))
print("w:br page", len(re.findall(br'w:type="page"', xml)))

root = ET.fromstring(xml)
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
page = 1
out = [f"===== PAGE {page} ====="]
for p_el in root.iter(W + "p"):
    saw_break = False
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
            saw_break = True
        elif el.tag == W + "drawing":
            out.append("[IMAGE]")
        elif el.tag == W + "t" and el.text:
            texts.append(el.text)
    line = "".join(texts).strip()
    if line:
        out.append(line)

print("pages approx", page)
print("\n".join(out))
