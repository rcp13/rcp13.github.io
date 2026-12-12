"""Makes the photographs of the NanoPure explainer from the project's final report.

    python3 scripts/nanopure-pictures.py "path/to/final-report.pdf"

The report is not in this repo. It needs Pillow and poppler's pdfimages. Each photograph is taken
out of the PDF as it was placed there, trimmed of any black bars, and saved twice under
public/work/nanopure/live/img/: at up to 1600 px wide and at 800 px wide. They are written as
plain JPEGs with no metadata.
"""
import subprocess, sys, tempfile
from pathlib import Path
from PIL import Image

src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / 'public/work/nanopure/live/img'
out.mkdir(parents=True, exist_ok=True)

# (page of the report, which colour picture on that page counting from 0, name here)
PICS = [
    (61, 0, 'device-top'),        # the device from above, with its inlet and outlet
    (62, 1, 'device-side'),       # the device clamped, in the greenhouse
    (61, 1, 'vacuum-line'),       # vacuum pump to the condenser
    (62, 0, 'condenser'),         # the copper coil in ice
    (71, 0, 'test-strips'),       # the three test strips
    (71, 1, 'bacteria-vials'),    # the three coliform test vials
]

def trim(im, dark=18):
    """Cut away black bars at the left and right."""
    box = im.convert('L').point(lambda v: 255 if v > dark else 0).getbbox()
    return im.crop((box[0], 0, box[2], im.height)) if box else im

with tempfile.TemporaryDirectory() as tmp:
    for page, index, name in PICS:
        stem = Path(tmp) / f'p{page}'
        subprocess.run(['pdfimages', '-f', str(page), '-l', str(page), '-png', str(src), str(stem)], check=True)
        # pdfimages numbers soft masks too; keep the colour pictures only
        files = [f for f in sorted(Path(tmp).glob(f'p{page}-*.png')) if Image.open(f).mode != 'L']
        im = trim(Image.open(files[index]).convert('RGB'))
        for width, suffix in [(1600, ''), (800, '-800')]:
            copy = im.copy()
            if copy.width > width:
                copy = copy.resize((width, round(copy.height * width / copy.width)), Image.LANCZOS)
            clean = Image.frombytes('RGB', copy.size, copy.tobytes())   # a new picture: nothing but the pixels is kept
            clean.save(out / f'{name}{suffix}.jpg', quality=84, optimize=True, progressive=True)
            if not suffix:
                print(f'{name}.jpg {clean.width}x{clean.height}')
