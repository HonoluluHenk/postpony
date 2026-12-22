#!/usr/bin/env python3
"""Where an e2e run spent its time, from Playwright's HTML report.

    python3 -I .agents/skills/app-testing/scripts/e2e-timings.py [playwright-report/index.html]

The report embeds a base64 zip: report.json plus one JSON per spec file with
every step's duration. "Summed" adds up all tests; wall time is roughly
summed / workers, because the suite is CPU-bound.
"""

import base64
import collections
import datetime
import io
import json
import re
import sys
import zipfile

SLOW_STEP_MS = 3000


def load(path):
    html = open(path, encoding="utf-8").read()
    data = re.search(r"data:application/zip;base64,([A-Za-z0-9+/=]+)", html)
    if not data:
        sys.exit(f"{path}: no embedded report data (is this a Playwright HTML report?)")
    archive = zipfile.ZipFile(io.BytesIO(base64.b64decode(data.group(1))))
    report = json.loads(archive.read("report.json"))
    files = [json.loads(archive.read(f["fileId"] + ".json")) for f in report["files"]]
    return report, files


def millis(iso):
    return datetime.datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000


class Totals:
    def __init__(self):
        self.ms = collections.Counter()
        self.count = collections.Counter()

    def add(self, key, duration):
        self.ms[key] += duration
        self.count[key] += 1

    def show(self, title, limit):
        print(f"\n{title}")
        for key, ms in self.ms.most_common(limit):
            n = self.count[key]
            print(f"{ms / 1000:8.1f} s  n={n:5d}  avg={ms / n:6.0f} ms  {key}")


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "playwright-report/index.html"
    report, files = load(path)
    matchers, kinds, lines = Totals(), Totals(), Totals()
    tests, slow_steps, starts = [], [], []

    def walk(step, depth, in_expect, test):
        title = step["title"]
        location = step.get("location")
        if depth == 0 and location:
            lines.add(f"{location['file'].split('/')[-1]}:{location['line']}", step["duration"])
        matcher = re.match(r'Expect "([^"(]*)', title)
        if matcher and not in_expect:
            matchers.add(matcher.group(1), step["duration"])
        children = step.get("steps", [])
        if not children:
            kinds.add(re.sub(r'[("].*', "", title).strip(), step["duration"])
            if step["duration"] >= SLOW_STEP_MS:
                slow_steps.append((step["duration"], title[:60], test))
        for child in children:
            walk(child, depth + 1, in_expect or bool(matcher), test)

    for spec in files:
        for test in spec["tests"]:
            name = f"{spec['fileName']} › {test['title']}"
            for result in test["results"]:
                tests.append((result["duration"], name))
                starts.append(millis(result["startTime"]))
                for step in result["steps"]:
                    walk(step, 0, False, name)

    summed = sum(duration for duration, _ in tests)
    stats = report["stats"]
    print(
        f"wall {report['duration'] / 1000:.1f} s, {stats['total']} tests "
        f"({stats['flaky']} flaky, {stats['unexpected']} failed, {len(tests) - stats['total']} retries), "
        f"summed {summed / 1000:.0f} s, {report['metadata'].get('actualWorkers')} workers, "
        f"first test after {(min(starts) - report['startTime']) / 1000:.1f} s"
    )
    matchers.show("Assertions by matcher", 6)
    kinds.show("Leaf steps by kind", 8)
    lines.show("Top-level steps by source line", 15)
    print("\nSlowest tests")
    for duration, name in sorted(tests, reverse=True)[:10]:
        print(f"{duration / 1000:8.1f} s  {name[:110]}")
    if slow_steps:
        print(f"\nSingle steps of {SLOW_STEP_MS / 1000:.0f} s or more (a round 5 or 10 s is a timeout, not work)")
        for duration, title, test in sorted(slow_steps, reverse=True)[:15]:
            print(f"{duration / 1000:8.1f} s  {title}  |  {test[:70]}")


main()
