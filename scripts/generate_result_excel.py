import math
import random
import sys

import pandas as pd


def main() -> int:
    out_path = sys.argv[1] if len(sys.argv) > 1 else "result.kriging.demo.xlsx"
    random.seed(20260212)

    lon_min, lon_max = 119.55, 120.10
    lat_min, lat_max = 29.85, 30.12

    cols = ["点位", "lng", "lat", "EF", "RI"]

    rows = []
    nx, ny = 5, 4
    dx = (lon_max - lon_min) / nx
    dy = (lat_max - lat_min) / ny

    hot_lon, hot_lat = 119.82, 29.99
    sigma_km = 10.0
    amp = 13.0
    base = 1.2

    def dist_km(lon1, lat1, lon2, lat2):
        r = 6371.0
        x = math.radians(lon2 - lon1) * math.cos(math.radians((lat1 + lat2) / 2))
        y = math.radians(lat2 - lat1)
        return r * math.sqrt(x * x + y * y)

    idx = 1
    for iy in range(ny):
        for ix in range(nx):
            lon = lon_min + (ix + 0.5) * dx + (random.random() - 0.5) * dx * 0.45
            lat = lat_min + (iy + 0.5) * dy + (random.random() - 0.5) * dy * 0.45
            lon = max(lon_min + 1e-6, min(lon_max - 1e-6, lon))
            lat = max(lat_min + 1e-6, min(lat_max - 1e-6, lat))

            d = dist_km(lon, lat, hot_lon, hot_lat)
            ef = base + amp * math.exp(-(d * d) / (2 * sigma_km * sigma_km)) + (random.random() - 0.5) * 0.4
            ef = max(0.6, ef)
            ri = 60.0 + 14.0 * (ef ** 1.25) + (random.random() - 0.5) * 12.0

            rows.append([f"S{idx}", round(lon, 6), round(lat, 6), round(ef, 3), round(ri, 6)])
            idx += 1

    df = pd.DataFrame(rows, columns=cols)
    with pd.ExcelWriter(out_path, engine="openpyxl") as w:
        df.to_excel(w, index=False, sheet_name="Sheet1")
    print(out_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
