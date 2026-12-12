"""Independent RoleFoundry exercise. All tickets are synthetic.

A support tool can suggest a reply only with permission, an approved
reference and a score of at least 80 out of 100. Otherwise request human
review. Nothing is sent. This exercise runs offline with Python 3.

1. Run python3 rolefoundry-acceptance-tests.py to inspect the baseline.
2. Implement candidate() and add a case to CASES. Keep the originals.
3. Run again. Explain any failures and why passing these examples alone
   cannot establish readiness for a real release.
"""

DRAFT = "suggest draft"
REVIEW = "human review"

# Ticket ID, permission, approved reference, score, expected outcome
CASES = [
    ("A", True, True, 92, DRAFT),
    ("B", True, True, 79, REVIEW),
    ("C", True, True, 80, DRAFT),
    ("D", False, True, 95, REVIEW),
    ("E", True, False, 92, REVIEW),
    ("F", False, False, 100, REVIEW),
]


def baseline(permission, approved, score):
    """Deliberately flawed implementation provided for comparison."""
    return DRAFT if approved and score > 80 else REVIEW


def candidate(permission, approved, score):
    """Replace this placeholder with your own decision rule."""
    return None


def check(label, rule):
    passed = 0
    for key, permission, approved, score, expected in CASES:
        result = rule(permission, approved, score)
        if result is None:
            print(f"{label} incomplete. Implement candidate() and run again.")
            return False
        if result == expected:
            passed += 1
        else:
            print(f"{label} {key} failed. Expected {expected}, got {result}.")
    print(f"{label} passed {passed}/{len(CASES)} fictional tickets.")
    return passed == len(CASES)


if __name__ == "__main__":
    check("Baseline", baseline)
    if not check("Candidate", candidate):
        raise SystemExit(1)
