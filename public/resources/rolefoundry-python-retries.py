"""RoleFoundry | Python retry challenge. Run with python3 rolefoundry-python-retries.py."""


def import_rows(rows, *, fixed):
    seen = {}
    for key, value in rows:
        if fixed:
            if key not in seen:
                seen[key] = value
        elif not seen.get(key):
            seen[key] = value
    return seen


if __name__ == "__main__":
    rows = [("A", 0), ("B", 4), ("A", 9)]
    for end in range(1, len(rows) + 1):
        for fixed in (False, True):
            result = import_rows(rows[:end], fixed=fixed)
            print(end, "Fixed" if fixed else "Original", result, sum(result.values()))

    expected = {"A": 0, "B": 4}
    assert sum(import_rows(rows, fixed=False).values()) == 13
    assert import_rows(rows, fixed=True) == expected
    assert import_rows(rows + rows, fixed=True) == expected
    assert import_rows([("A", 0)], fixed=True) == {"A": 0}
    assert import_rows([], fixed=True) == {}
    print("All checks passed.")
