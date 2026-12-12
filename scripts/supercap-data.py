"""Makes explainers/supercapacitor/data.js from the lab's own data files.

    python3 scripts/supercap-data.py "path/to/NE455D"

The folder is the course folder for NE 455D, which is not in this repo. It needs openpyxl and xlrd.
Nothing is modelled here: the curves are the recorded scans, thinned to every second point, and
the cycling series are the per-cycle values worked out in the lab's own spreadsheets, averaged in
bins so the page stays small.
"""
import json, sys, statistics as st
from pathlib import Path
import openpyxl, xlrd

src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / 'explainers/supercapacitor/data.js'

def thin(pts, k=2):
    keep = pts[::k]
    if keep[-1] != pts[-1]:
        keep.append(pts[-1])
    return {'v': [round(p[0], 3) for p in keep], 'i': [round(p[1] * 1000, 3) for p in keep]}  # volts, milliamps

# ---- cyclic voltammetry -------------------------------------------------------------------
cv = {'ni': {'w1': {}, 'w2': {}}, 'cell': {'w1': {}, 'w2': {}}, 'ext': []}
wb = openpyxl.load_workbook(src / 'CV Scan Data (Ni Foam).xlsx', data_only=True, read_only=True)
# Sheet1..Sheet4 hold the second scan at each rate (scans 2, 4, 6, 8), the ones plotted in the report.
for sheet, rate in zip(['Sheet1', 'Sheet2', 'Sheet3', 'Sheet4'], [5, 20, 50, 100]):
    rows = [r for r in wb[sheet].iter_rows(values_only=True)][2:]
    cv['ni']['w1'][rate] = thin([(r[1], r[2]) for r in rows if r[1] is not None])
    cv['ni']['w2'][rate] = thin([(r[3], r[4]) for r in rows if r[3] is not None])
rows = [r for r in wb['Extended Range Data'].iter_rows(values_only=True)]
for col, week, lo, hi in [(1, 1, 0, 0.5), (3, 1, 0, 1), (5, 1, 0, 1.3), (7, 2, -1, 0.6), (9, 2, -1.3, 1)]:
    pts = [(r[col], r[col + 1]) for r in rows[3:] if r[col] is not None]
    cv['ext'].append(dict(week=week, lo=lo, hi=hi, **thin(pts, 3)))
wb = openpyxl.load_workbook(src / 'CV Scan Data (Coin Cell).xlsx', data_only=True, read_only=True)
rows = [r for r in wb['All Scans'].iter_rows(values_only=True)]
for col, week, rate in [(1, 'w1', 5), (3, 'w1', 20), (5, 'w1', 100), (7, 'w2', 5), (9, 'w2', 20), (11, 'w2', 100)]:
    cv['cell'][week][rate] = thin([(r[col], r[col + 1]) for r in rows[3:] if r[col] is not None])

# ---- charge and discharge cycling ---------------------------------------------------------
def secs(t):
    h, m, s = t.split(':')
    return int(h) * 3600 + int(m) * 60 + float(s)

def cycling(pattern, names, show, bin_size=10):
    # The workbooks are found by the start of their names, so the rest of a file name stays out of this repo.
    found = sorted(src.glob(pattern))
    if len(found) != 1:
        sys.exit(f'expected one file matching {pattern!r} in {src}, found {len(found)}')
    wb = xlrd.open_workbook(found[0], on_demand=True)
    ws = wb.sheet_by_name('step')
    hdr = ws.row_values(0)
    H = {h: i for i, h in enumerate(hdr)}
    dis = [ws.row_values(i) for i in range(1, ws.nrows) if ws.cell_value(i, 2) == 'CC_DChg']
    col = lambda name: [float(r[H[name]]) for r in dis]
    series = {key: col(name) for key, name in names.items()}
    means = {key: st.mean(v) for key, v in series.items()}
    bins = {key: [round(st.mean(v[i:i + bin_size]), 4) for i in range(0, len(v), bin_size)] for key, v in series.items() if key in ('c', 'rs')}
    # the recorded voltage for a few whole cycles
    rec = wb.sheet_by_name('record_1')
    trace, t0, base, last_step = [], None, 0.0, None
    for i in range(1, rec.nrows):
        cyc = int(float(rec.cell_value(i, 0)))
        if cyc < show[0]:
            continue
        if cyc > show[1]:
            break
        step, t = rec.cell_value(i, 1), secs(rec.cell_value(i, 4))
        if step != last_step:
            base = trace[-1][0] if trace else 0.0
            last_step = step
        trace.append((round(base + t, 1), round(float(rec.cell_value(i, 5)), 4), 1 if rec.cell_value(i, 2) == 'CC_Chg' else -1))
    steps = []
    for r in dis:
        cyc = int(float(r[0]))
        if show[0] <= cyc <= show[1]:
            steps.append({'cycle': cyc, 'start': float(r[H['Start Voltage(V)']]), 'end': float(r[H['End Voltage(V)']]),
                          'rs': round(float(r[H[names['rs']]]), 3), 'c': round(float(r[H[names['c']]]), 4), 'q': round(float(r[H['Capacity (C)']]), 4)})
    return {'cycles': len(dis), 'bin': bin_size, 'means': {k: round(v, 4) for k, v in means.items()}, 'bins': bins,
            'trace': {'t': [p[0] for p in trace], 'v': [p[1] for p in trace], 'dir': [p[2] for p in trace]}, 'steps': steps}

cyc = {
    'w1': cycling('Base Coin Cell 10k Cycles*.xls',
                  {'c': 'Capacitance (F)', 'rs': 'Rs (Ohm)', 'cgcell': 'Cg cell Active (F/g)', 'cg': 'Cg', 'e': 'Energy Density (Wh/kg)', 'p': 'Power Density (W/kg)'}, (100, 102)),
    'w2': cycling('Raw Data/Week 2 Coin Cell Full CC-CD*.xls',
                  {'c': 'Capacitance (F)', 'rs': 'Resistance Rs (Ohm)', 'cgcell': 'C gcell(F/g)', 'cg': 'Cg(F/g)', 'e': 'Energy Density (Wh/kg)', 'p': 'Power Density (W/kg)'}, (100, 102)),
}

body = json.dumps({'cv': cv, 'cyc': cyc}, separators=(',', ':'))
out.write_text('/* Made by scripts/supercap-data.py from the lab data files. Do not edit by hand. */\nconst DATA = ' + body + ';\n')
print(f'wrote {out} ({len(body) // 1024} KB)')
for w in ('w1', 'w2'):
    print(w, cyc[w]['cycles'], 'discharges', cyc[w]['means'], len(cyc[w]['trace']['t']), 'trace points', cyc[w]['steps'])
