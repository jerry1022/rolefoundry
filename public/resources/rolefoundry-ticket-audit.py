"""Run with Python 3. Uses fictional data and the standard library only."""
import csv
from io import StringIO

EXPORT = """ticket,minutes
A,12
B,8
A,20
C,
D,0
B,-2
C,5
,7
"""


def audit(text, keep_last=False):
    """Read valid rows in export order. An invalid update never erases a valid row."""
    tickets = {}
    rejected, repeated = [], []
    rows = csv.reader(StringIO(text, newline=""))
    if next(rows, None) != ["ticket", "minutes"]:
        raise ValueError("Expected ticket,minutes header")
    for line, row in enumerate(rows, 2):
        if len(row) != 2:
            rejected.append(line)
            continue
        ticket, raw = (value.strip() for value in row)
        if not ticket or not raw.isascii() or not raw.isdecimal() or len(raw) > 9:
            rejected.append(line)
            continue
        if ticket in tickets:
            repeated.append(line)
            if not keep_last:
                continue
        tickets[ticket] = int(raw)
    return tickets, rejected, repeated


if __name__ == "__main__":
    for policy in ("first", "last"):
        kept, bad, repeats = audit(EXPORT, keep_last=policy == "last")
        print(policy, "valid row per ticket", kept)
        print("total minutes", sum(kept.values()), "rejected", bad, "repeated", repeats)
        assert bad == [5, 7, 9] and repeats == [4]
        assert kept["B"] == 8 and kept["D"] == 0
    # Add a header-only example, then try a correction without a timestamp.
