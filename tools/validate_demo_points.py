from __future__ import annotations

import sys

from openpyxl import load_workbook


def classify_ef(v: float) -> str:
    if v < 0:
        return "INVALID"
    if v <= 1:
        return "未富集"
    if v <= 2:
        return "轻微富集"
    if v <= 5:
        return "中度富集"
    if v <= 20:
        return "显著富集"
    if v <= 40:
        return "强烈富集"
    return "极强富集"


def classify_ri(v: float) -> str:
    if v < 0:
        return "INVALID"
    if v <= 100:
        return "轻微生态风险"
    if v <= 200:
        return "中等生态风险"
    if v <= 400:
        return "较高生态风险"
    return "高生态风险"


def main() -> int:
    if len(sys.argv) < 2:
        print("usage: python tools/validate_demo_points.py <file.xlsx>")
        return 2
    path = sys.argv[1]
    wb = load_workbook(path, data_only=True)
    ws = wb.active

    headers = [ws.cell(row=1, column=c).value for c in range(1, ws.max_column + 1)]
    header_map = {str(v).strip(): i + 1 for i, v in enumerate(headers) if v is not None}
    col_ef = header_map.get("EF")
    col_ri = header_map.get("RI")
    if not col_ef or not col_ri:
        raise RuntimeError(f"缺少 EF/RI 列，表头={headers}")

    ef_counts: dict[str, int] = {}
    ri_counts: dict[str, int] = {}
    ef_min = float("inf")
    ef_max = float("-inf")
    ri_min = float("inf")
    ri_max = float("-inf")
    bad = 0

    for r in range(2, ws.max_row + 1):
        ef = ws.cell(row=r, column=col_ef).value
        ri = ws.cell(row=r, column=col_ri).value
        if not isinstance(ef, (int, float)) or not isinstance(ri, (int, float)):
            bad += 1
            continue
        ef = float(ef)
        ri = float(ri)
        ef_min = min(ef_min, ef)
        ef_max = max(ef_max, ef)
        ri_min = min(ri_min, ri)
        ri_max = max(ri_max, ri)
        ef_counts[classify_ef(ef)] = ef_counts.get(classify_ef(ef), 0) + 1
        ri_counts[classify_ri(ri)] = ri_counts.get(classify_ri(ri), 0) + 1

    print("rows:", ws.max_row - 1, "bad_rows:", bad)
    print("EF min/max:", ef_min, ef_max, "counts:", ef_counts)
    print("RI min/max:", ri_min, ri_max, "counts:", ri_counts)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

