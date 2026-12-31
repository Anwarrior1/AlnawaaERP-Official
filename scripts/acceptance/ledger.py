#!/usr/bin/env python3
"""Join the audited roster to Node TAP by exact test title."""
from collections import Counter
import csv
import json
from pathlib import Path
import re
import sys


def findings(title, failure):
    tags = {"SYS-01"}
    if failure == "hookFailed":
        tags.add("REL-01")
    if re.search(r"permission|role|authoriz|session|csrf|forg|AC15|AC16", title, re.I):
        tags.add("SEC-01")
    if re.search(r"bootstrap|object ownership", title, re.I):
        tags.add("SEC-02")
    if re.search(r"rollback|atomic|concurr|duplicate|idempoten|serializ|stale", title, re.I):
        tags.add("INT-01")
    if re.search(r"decimal|amount|quantit|rounding|thousandth|dated|cutoff", title, re.I):
        tags.add("INT-03")
    if re.search(r"posting|reconcil|inventory|payable|receivable|journal|financial|control", title, re.I):
        tags.add("INT-04")
    if re.search(r"restore|backup|reset", title, re.I):
        tags.add("REC-01")
    return ";".join(sorted(tags))


def main(directory):
    roster = json.loads((directory / "roster.json").read_text())
    tap = (directory / "tests.tap").read_text().splitlines()
    results = {}
    other = []
    for index, line in enumerate(tap):
        match = re.fullmatch(r"(ok|not ok) (\d+) - (.*?)(?: # (SKIP| TODO) ?(.*))?", line)
        if not match:
            continue
        outcome, number, name, qualifier, reason = match.groups()
        fields = {}
        for item in tap[index + 1:]:
            if item == "  ..." or not item.startswith("  "):
                break
            key, separator, value = item.partition(": ")
            if separator and key in {"  duration_ms", "  failureType", "  location", "  error", "  code"}:
                fields[key.strip()] = value
        failure = fields.get("failureType", "")
        if qualifier:
            state = "skipped"
        elif failure in {"hookFailed", "cancelledByParent"}:
            state = "blocked"
            reason = fields.get("error")
        else:
            state = "passed" if outcome == "ok" else "failed"
        entry = (state, number, index + 1, fields.get("duration_ms", ""),
                 fields.get("location", ""), failure, reason or fields.get("error", ""),
                 findings(name, failure) if state != "passed" else "")
        if name not in roster:
            other.append((name, *entry))
            continue
        if name in results:
            raise ValueError(f"Duplicate TAP result for {name}")
        results[name] = entry
    header = ["test", "state", "TAP number", "TAP line", "duration ms", "location",
              "failure type", "reason", "related audit IDs (triage)"]
    with (directory / "ledger.csv").open("w", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(header)
        for name in roster:
            writer.writerow((name, *results.get(name, ("blocked", "", "", "", "", "", "No TAP result", "SYS-01"))))
    with (directory / "other-tap-entries.csv").open("w", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(header)
        writer.writerows(other)
    totals = Counter(results.get(name, ("blocked",))[0] for name in roster)
    print(json.dumps({name: totals[name] for name in ("passed", "failed", "skipped", "blocked")}, indent=2))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
