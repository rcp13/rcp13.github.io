"""Reads the NE 454B mask layout (a GDS file) and writes the geometry the MEMS page draws.

    pip install gdstk
    python scripts/mems-mask-data.py "path/to/NE454B Lab 3 - Final Layouts.GDS"

It writes src/data/mems-mask.json. The GDS file itself stays out of this repo. Everything in
the output is read from the file's own polygons: outlines, release holes and the sizes worked
out from them. The lettering drawn on the mask (device numbers, and a name and student number)
is left out. Coordinates are in um, with the origin at the top left of the frame and y down.
"""
import collections
import json
import pathlib
import sys

import gdstk

FRAME, CR, SIN, RESIST, AL = 100, 101, 102, 103, 104

lib = gdstk.read_gds(sys.argv[1])
cell = max(lib.cells, key=lambda c: len(c.polygons))
by = collections.defaultdict(list)
for p in cell.polygons:
    by[p.layer].append(p)

(fx0, fy0), (fx1, fy1) = gdstk.Cell('f').add(*by[FRAME]).bounding_box()


def num(v):
    v = round(float(v) * 2) / 2
    return int(v) if v == int(v) else v


def X(x):
    return num(x - fx0)


def Y(y):
    return num(fy1 - y)


def pts(poly):
    return [[X(x), Y(y)] for x, y in poly.points]


def box(poly):
    (x0, y0), (x1, y1) = poly.bounding_box()
    return (x0, y0, x1, y1)


def touches(a, b, pad=0):
    return a[0] - pad < b[2] and b[0] - pad < a[2] and a[1] - pad < b[3] and b[1] - pad < a[3]


def uniq(vals):
    out = []
    for v in sorted(vals):
        if not out or abs(v - out[-1]) > 0.01:
            out.append(v)
    return out



devices = []
for al in [p for p in by[AL] if len(p.points) > 4]:
    b = box(al)
    # The release holes are the 10 um squares cut out of the aluminum.
    rect = gdstk.rectangle((b[0] - 1, b[1] - 1), (b[2] + 1, b[3] + 1))
    holes = [q for q in gdstk.boolean(rect, al, 'not') if len(q.points) == 4 and abs(q.area() - 100) < 1]
    outline = gdstk.boolean(al, holes, 'or')
    assert len(outline) == 1
    outline = outline[0]
    rows = collections.defaultdict(list)
    for h in holes:
        hb = box(h)
        rows[Y(hb[3])].append(X(hb[0]))
    lists, row_list = [], []
    for y in sorted(rows):
        xs = sorted(rows[y])
        if xs not in lists:
            lists.append(xs)
        row_list.append([y, lists.index(xs)])

    resist = [p for p in by[RESIST] if touches(box(p), b)]
    assert len(resist) == 1
    rb = box(resist[0])
    cr = [p for p in by[CR] if touches(box(p), b)]
    sin = [p for p in by[SIN] if len(p.points) == 8 and p.area() > 1e5 and touches(box(p), b)]
    pads = [p for p in by[AL] if len(p.points) == 4 and cr and touches(box(p), box(cr[0]))]

    xs = uniq(x for x, _ in outline.points)
    ys = uniq(y for _, y in outline.points)
    if cr:
        kind = 'esa'
        # A plate on two beams. Along the beams the outline steps pad, beam, plate, beam, pad.
        along, across = (xs, ys) if len(xs) == 6 and (xs[5] - xs[0]) > (ys[5] - ys[0]) else (ys, xs)
        if len(along) != 6:
            along, across = across, along
        dims = {
            'plate': [num(along[3] - along[2]), num(across[5] - across[0])],
            'beam': [num(along[2] - along[1]), num(across[3] - across[2])],
        }
    else:
        kind = 'eta'
        # Pads at the top. Left to right: hot arm, gap, flexure, and the cold arm below it.
        dims = {
            'hot': [num(xs[2] - xs[1]), num(ys[3] - ys[0])],
            'gap': num(xs[3] - xs[2]),
            'flexure': [num(xs[4] - xs[3]), num(ys[3] - ys[2])],
            'cold': [num(xs[6] - xs[3]), num(ys[2] - ys[0])],
        }
    full = [min(b[0], rb[0]), min(b[1], rb[1]), max(b[2], rb[2]), max(b[3], rb[3])]
    for p in cr + sin + pads:
        pb = box(p)
        full = [min(full[0], pb[0]), min(full[1], pb[1]), max(full[2], pb[2]), max(full[3], pb[3])]
    devices.append({
        'kind': kind,
        'box': [X(full[0]), Y(full[3]), X(full[2]), Y(full[1])],
        'cx': (b[0] + b[2]) / 2, 'cy': (b[1] + b[3]) / 2,
        'dims': dims,
        'holes': len(holes),
        'cr': pts(cr[0]) if cr else None,
        'sin': pts(sin[0]) if sin else None,
        'resist': [X(rb[0]), Y(rb[3]), num(rb[2] - rb[0]), num(rb[3] - rb[1])],
        'al': pts(outline),
        'pads': [[X(box(p)[0]), Y(box(p)[3]), num(box(p)[2] - box(p)[0]), num(box(p)[3] - box(p)[1])] for p in pads],
        'holeLists': lists,
        'holeRows': row_list,
    })

# Name them as the mask does: rows from the top are ESA, modified ESA, ETA, modified ETA,
# and each row counts 1 to 3 from the left.
devices.sort(key=lambda d: -d['cy'])
named = []
for r, label in enumerate(['ESA', 'ESA', 'ETA', 'ETA']):
    row = sorted(devices[r * 3:r * 3 + 3], key=lambda d: d['cx'])
    for i, d in enumerate(row):
        assert d['kind'] == label.lower()
        d['name'] = '%s %d%s' % (label, i + 1, ' mod' if r % 2 else '')
        d['mod'] = bool(r % 2)
        del d['cx'], d['cy']
        named.append(d)

out = {
    'size': [num(fx1 - fx0), num(fy1 - fy0)],
    'frame': [[X(box(p)[0]), Y(box(p)[3]), num(box(p)[2] - box(p)[0]), num(box(p)[3] - box(p)[1])] for p in by[FRAME]],
    'hole': 10,
    'devices': named,
}
dest = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'data' / 'mems-mask.json'
dest.write_text(json.dumps(out, separators=(',', ':')) + '\n')
print('wrote', dest, dest.stat().st_size, 'bytes,', sum(d['holes'] for d in named), 'release holes')
for d in named:
    print(d['name'], d['dims'], d['holes'], 'holes', 'box', d['box'])
