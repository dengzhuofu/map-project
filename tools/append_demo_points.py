from __future__ import annotations

import random
import re
import sys
from copy import copy
from dataclasses import dataclass
from typing import Iterable

from openpyxl import load_workbook


@dataclass(frozen=True)
class RangeSpec:
    label: str
    lo: float
    hi: float | None


EF_SPECS: list[RangeSpec] = [
    RangeSpec("未富集", 0.0, 1.0),
    RangeSpec("轻微富集", 1.0, 2.0),
    RangeSpec("中度富集", 2.0, 5.0),
    RangeSpec("显著富集", 5.0, 20.0),
    RangeSpec("强烈富集", 20.0, 40.0),
    RangeSpec("极强富集", 40.0, None),
]

RI_SPECS: list[RangeSpec] = [
    RangeSpec("轻微生态风险", 0.0, 100.0),
    RangeSpec("中等生态风险", 100.0, 200.0),
    RangeSpec("较高生态风险", 200.0, 400.0),
    RangeSpec("高生态风险", 400.0, None),
]


def weighted_choice(rng: random.Random, items: list[RangeSpec], weights: list[float]) -> RangeSpec:
    total = float(sum(weights))
    if total <= 0:
        return items[0]
    x = rng.random() * total
    s = 0.0
    for it, w in zip(items, weights):
        s += float(w)
        if x <= s:
            return it
    return items[-1]


def gen_value(rng: random.Random, spec: RangeSpec, tail_hi: float) -> float:
    if spec.hi is None:
        return rng.uniform(spec.lo, max(spec.lo + 1e-6, tail_hi))
    return rng.uniform(spec.lo, spec.hi)


def iter_values(ws, col: int, start_row: int, end_row: int) -> Iterable[float]:
    for r in range(start_row, end_row + 1):
        v = ws.cell(row=r, column=col).value
        if isinstance(v, (int, float)):
            yield float(v)


def main() -> int:
    if len(sys.argv) < 2:
        print("usage: python tools/append_demo_points.py <file.xlsx> [count] [seed]")
        return 2

    path = sys.argv[1]
    count = int(sys.argv[2]) if len(sys.argv) >= 3 else 100
    seed = int(sys.argv[3]) if len(sys.argv) >= 4 else 20260225
    rng = random.Random(seed)

    wb = load_workbook(path)
    ws = wb.active

    headers = [ws.cell(row=1, column=c).value for c in range(1, ws.max_column + 1)]
    header_map = {str(v).strip(): i + 1 for i, v in enumerate(headers) if v is not None}

    col_id = header_map.get("点位")
    col_lng = header_map.get("lng")
    col_lat = header_map.get("lat")
    col_ef = header_map.get("EF")
    col_ri = header_map.get("RI")

    if not all([col_id, col_lng, col_lat, col_ef, col_ri]):
        raise RuntimeError(f"缺少必要列，当前表头={headers}")

    start_row = 2
    last_row = ws.max_row

    lngs = list(iter_values(ws, col_lng, start_row, last_row))
    lats = list(iter_values(ws, col_lat, start_row, last_row))
    if not lngs or not lats:
        raise RuntimeError("未找到有效经纬度数据")

    min_lng, max_lng = min(lngs), max(lngs)
    min_lat, max_lat = min(lats), max(lats)

    id_re = re.compile(r"^S(\d+)$", re.IGNORECASE)
    max_id_num = 0
    for r in range(start_row, last_row + 1):
        v = ws.cell(row=r, column=col_id).value
        if not isinstance(v, str):
            continue
        m = id_re.match(v.strip())
        if not m:
            continue
        max_id_num = max(max_id_num, int(m.group(1)))

    style_src_row = last_row if last_row >= 2 else 1
    style_src_cells = [ws.cell(row=style_src_row, column=c) for c in range(1, ws.max_column + 1)]

    ef_weights = [0.38, 0.22, 0.18, 0.14, 0.06, 0.02]
    ri_weights = [0.50, 0.25, 0.17, 0.08]

    for i in range(count):
        row = ws.max_row + 1
        for c in range(1, ws.max_column + 1):
            dst = ws.cell(row=row, column=c)
            src = style_src_cells[c - 1]
            dst._style = copy(src._style)
            dst.number_format = src.number_format
            dst.comment = None

        max_id_num += 1
        pid = f"S{max_id_num}"

        lng = rng.uniform(min_lng, max_lng)
        lat = rng.uniform(min_lat, max_lat)

        ef_spec = weighted_choice(rng, EF_SPECS, ef_weights)
        ri_spec = weighted_choice(rng, RI_SPECS, ri_weights)
        ef = gen_value(rng, ef_spec, tail_hi=80.0)
        ri = gen_value(rng, ri_spec, tail_hi=800.0)

        ws.cell(row=row, column=col_id).value = pid
        ws.cell(row=row, column=col_lng).value = round(lng, 6)
        ws.cell(row=row, column=col_lat).value = round(lat, 6)
        ws.cell(row=row, column=col_ef).value = round(ef, 3)
        ws.cell(row=row, column=col_ri).value = round(ri, 5)

    wb.save(path)
    print(f"OK: appended {count} rows to {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
