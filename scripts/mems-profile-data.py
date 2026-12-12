"""Reads the stylus profilometer scans from the NE 455B lab and writes what the MEMS page plots.

    python scripts/mems-profile-data.py "path/to/folder of the scans' .csv files"

It writes src/data/mems-profiles.json and needs only Python itself. Each scan is 2 mm long and
3000 points. The page gets every fourth point, in angstroms. The cursor positions and the step
height of each reading are not in the .csv files: they are copied here from the instrument's
own screenshots, saved beside the scans. The script recomputes each step from the trace and
stops if it is not within half a percent of the instrument's value.
"""
import csv
import json
import pathlib
import statistics
import sys

src = pathlib.Path(sys.argv[1])

# Scans by file name. Cr.csv, Cr+SiN.csv and SiN.csv hold the same trace, read three ways.
SCANS = {'stack': 'Cr+SiN', 'cr': 'Cr-2', 'resist': 'PR', 'al': 'Al+PR'}
# name, scan, reference cursor (left edge, width), measurement cursor (left edge, width), step in angstroms
READINGS = [
    ('Chromium', 'cr', 36.8372, 42.2293, 138.3549, 47.4613, 2865.81),
    ('Chromium, first scan', 'stack', 13.2055, 42.2293, 256.9615, 47.4613, 2843.77),
    ('Nitride', 'stack', 250.5117, 42.2293, 351.8840, 47.4613, 2651.01),
    ('Chromium and nitride', 'stack', 10.0414, 42.2293, 150.9647, 47.4613, 5489.69),
    ('Photoresist', 'resist', 124.3891, 42.2293, 227.4987, 10.0907, 29617.0),
    ('Aluminum on photoresist', 'al', 110.0624, 42.2293, 211.5802, 47.4613, 48562.22),
]


def load(name):
    rows = list(csv.reader(open(src / (name + '.csv'), encoding='utf-8-sig')))
    start = next(i for i, r in enumerate(rows) if r and r[0].startswith('Lateral'))
    return [(float(r[0]), float(r[1])) for r in rows[start + 1:] if len(r) >= 2 and r[0]]


assert load('Cr') == load('Cr+SiN') == load('SiN')
traces = {key: load(name) for key, name in SCANS.items()}
out = {'step': None, 'scans': {}, 'readings': []}
for key, d in traces.items():
    out['step'] = round((d[4][0] - d[0][0]), 4)
    out['scans'][key] = [round(z) for _, z in d[::4]]
for name, key, rp, rw, mp, mw, ash in READINGS:
    d = traces[key]
    ref = statistics.mean(z for x, z in d if rp <= x <= rp + rw)
    top = statistics.mean(z for x, z in d if mp <= x <= mp + mw)
    assert abs((top - ref) - ash) / ash < 0.005, (name, top - ref, ash)
    out['readings'].append({'name': name, 'scan': key, 'r': [round(rp, 1), round(rw, 1)], 'm': [round(mp, 1), round(mw, 1)], 'ref': round(ref), 'top': round(top), 'step': ash})
    print('%-26s instrument %9.2f A, from the trace %9.2f A' % (name, ash, top - ref))

dest = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'data' / 'mems-profiles.json'
dest.write_text(json.dumps(out, separators=(',', ':')) + '\n')
print('wrote', dest, dest.stat().st_size, 'bytes')
