"""Makes explainers/nanopure/data.js from the project's test data workbook.

    python3 scripts/nanopure-data.py "path/to/test-data.xlsx"

The workbook is not in this repo. It needs openpyxl. Nothing is modelled here: the values are
copied from the cells as they were recorded. The two scaled production rates are worked from
the recorded volumes by the workbook's own formulas, so they are read as the formulas give them.
"""
import json, sys
from pathlib import Path
import openpyxl

src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / 'explainers/nanopure/data.js'

ws = openpyxl.load_workbook(src, data_only=True)['Sheet1']
val = lambda ref: ws[ref].value

# ---- dry membranes in sunlight: surface temperature each minute, by infrared thermometer ----
rows = range(3, 19)
temp = {
    't': [val(f'A{r}') for r in rows],          # minutes
    'd20': [val(f'B{r}') for r in rows],        # 20 nm particles, deg C
    'd50': [val(f'C{r}') for r in rows],        # 50 nm particles, deg C
}
assert temp['t'] == list(range(16)), temp['t']
# single readings taken around the production test
spot = {
    'd20_before': {'t': val('I3'), 'c': val('J3')},   # 20 nm, dry, before the test
    'd50_wet': {'t': val('O3'), 'c': val('P3')},      # 50 nm, wet, after the test
}

# ---- water production: what was collected, and the workbook's scaling to 20 membranes ----
def run(col_t, col_v, label, count):
    assert str(count) in val(f'{col_t}1'), val(f'{col_t}1')
    return {
        'label': label, 'membranes': count,
        'minutes': val(f'{col_t}3'), 'ml': val(f'{col_v}3'),
        'ml_per_h': round(val(f'{col_v}4'), 4),          # the same membranes, for an hour
        'scaled': round(val(f'{col_v}5'), 2),            # 20 membranes, for an hour
    }
prod = {
    'd20': run('U', 'V', '20 nm', 7),
    'd50': run('Z', 'AA', '50 nm', 6),
    # the summary table the report and poster quote
    'reported': {'none': val('AA13'), 'd50': val('AA14'), 'd20': val('AA15')},
}

# ---- water quality: the test strip readings ----
quality = []
for r in range(3, 10):
    quality.append({'name': val(f'AD{r}'), 'feed': val(f'AE{r}'), 'd50': val(f'AF{r}'), 'd20': val(f'AG{r}')})

data = {'temp': temp, 'spot': spot, 'prod': prod, 'quality': quality}
out.write_text(
    '/* The recorded test data: made by scripts/nanopure-data.py from the project workbook. */\n'
    'const DATA = ' + json.dumps(data, separators=(',', ':')) + ';\n'
)
print(f'wrote {out.relative_to(out.parent.parent.parent)} ({out.stat().st_size} bytes)')
