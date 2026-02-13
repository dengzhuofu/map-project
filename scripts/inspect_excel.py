import sys
import pandas as pd


def main() -> int:
    path = sys.argv[1] if len(sys.argv) > 1 else "result.backup.xlsx"
    xl = pd.read_excel(path, sheet_name=None)
    print("sheets:", list(xl.keys()))
    for name, df in xl.items():
        print("\n==", name, "==")
        print("shape", df.shape)
        print("cols", list(df.columns))
        print(df.to_string(index=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
