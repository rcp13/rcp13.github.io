"""Makes explainers/nanopure/data.js from the project's test data workbook.

    python3 scripts/nanopure-data.py "path/to/test-data.xlsx"

The workbook is not in this repo. It needs openpyxl. Nothing is modelled here: the values are
copied from the cells as they were recorded. The production rates are the workbook's summary
table, which is what the report and the poster give.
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

# ---- water production: the summary table, in mL an hour for twenty membranes ----
prod = {'none': val('AA13'), 'd50': val('AA14'), 'd20': val('AA15')}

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
