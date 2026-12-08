"""Compare JSON parsing with strict validation on fictional support tickets.

Requires Pydantic 2. Run with: python rolefoundry-structured-output-starter.py
"""

import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError


class SupportTicket(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    ticket_id: str = Field(pattern=r"^T-[0-9]{3}$")
    queue: Literal["billing", "technical"]
    urgent: bool


# Add a new case and decide whether it should be eligible to route.
CASES = (
    ("valid_ticket", '{"ticket_id":"T-101","queue":"billing","urgent":false}', True),
    ("missing_priority", '{"ticket_id":"T-102","queue":"technical"}', False),
    ("string_instead_of_bool", '{"ticket_id":"T-103","queue":"technical","urgent":"false"}', False),
    ("unknown_queue", '{"ticket_id":"T-104","queue":"other","urgent":true}', False),
    ("unexpected_action", '{"ticket_id":"T-105","queue":"billing","urgent":false,"approved_refund":true}', False),
    ("invalid_json", '{"ticket_id":"T-106","queue":"billing","urgent":', False),
)


def main() -> int:
    parsed_count = 0
    routed_count = 0
    mismatches = 0
    for name, payload, expected_route in CASES:
        try:
            json.loads(payload)
            parsed = True
        except json.JSONDecodeError:
            parsed = False
        try:
            SupportTicket.model_validate_json(payload)
            route = True
            reason = ""
        except ValidationError as error:
            route = False
            reason = ", ".join(issue["type"] for issue in error.errors(include_input=False))

        parsed_count += int(parsed)
        routed_count += int(route)
        mismatches += int(route != expected_route)
        decision = "eligible to route" if route else f"hold for review ({reason})"
        print(f"{name}: JSON parsed={parsed}, decision={decision}")

    print(f"Parsed {parsed_count}/{len(CASES)}; eligible to route {routed_count}/{len(CASES)}.")
    print(f"Decisions that disagree with the expected outcome: {mismatches}")
    return int(mismatches != 0)


if __name__ == "__main__":
    raise SystemExit(main())
