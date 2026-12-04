"""Validate the handoff and its sample-data oracles. Run with Python 3."""
import heapq
import json
from pathlib import Path
from xml.etree import ElementTree

root = Path(__file__).resolve().parent
seed = json.loads((root / "data/scenario.json").read_text())
for name in ("README.md", "PRD.md", "design.md", "checks.md", "phases.md", "contracts.md",
             "PROMPT.md", "state.md", "integrations.md", "sources/hackathon-brief.pdf",
             "ui-reference/index.html", "ui-reference/layout.css"):
    assert (root / name).stat().st_size > 0, name
assert len(list((root / "assets/visuals").glob("*.png"))) == 7
assert len(ElementTree.parse(root / "assets/icons.svg").getroot()) == 12
by_id = {s["id"]: s for s in seed["services"]}

def mins(t):
    h, m = map(int, t.split(":"))
    return h * 60 + m

for service in by_id.values():
    assert len(service["segmentFares"]) == len(service["stops"]) - 1
    for a, b in zip(service["stops"], service["stops"][1:]):
        assert mins(a["dep"]) < mins(b["arr"])
assert sum(by_id["H1"]["segmentFares"]) == 1200
assert sum(by_id["H2"]["segmentFares"] + by_id["H3"]["segmentFares"]) == 980
assert mins(by_id["H3"]["stops"][0]["dep"]) - mins(by_id["H2"]["stops"][-1]["arr"]) == 20
assert mins(by_id["H1"]["stops"][1]["dep"]) - mins(by_id["R1"]["stops"][-1]["arr"]) >= seed["minimumInterchangeMinutes"]
assert {s["railType"] for s in by_id.values()} == {"regular", "bullet"}
assert seed["platformZoneOrder"]["1"][seed["formation"].index("C2")] == "D"
assert seed["platformZoneOrder"]["2"][seed["formation"].index("C2")] == "B"
assert seed["platformZoneOrder"]["2"][seed["formation"][::-1].index("C2")] == "C"

def walk(goal, step_free=False, close_lift=False):
    graph = {}
    for a, b, duration, accessible in seed["stationMap"]["edges"]:
        assert a in seed["stationMap"]["nodes"] and b in seed["stationMap"]["nodes"]
        if (step_free and not accessible) or (close_lift and "lift" in (a, b)):
            continue
        graph.setdefault(a, []).append((duration, b))
        graph.setdefault(b, []).append((duration, a))
    queue = [(0, "east")]
    visited = set()
    while queue:
        duration, node = heapq.heappop(queue)
        if node in visited:
            continue
        if node == goal:
            return duration
        visited.add(node)
        for cost, target in graph.get(node, []):
            heapq.heappush(queue, (duration + cost, target))

assert walk("p2B") == 8
assert walk("p2B", True) == 10
assert walk("p2B", True, True) is None
assert walk("p1D", True) == 9
feasible = [t for t in seed["access"]["busArrivalsAtEastEntrance"]
            if mins(t) + walk("p1D", True) <= mins(seed["boardingCloses"])]
assert feasible[-1] == "08:12"
print("PASS: kit contents, service data, transfer, fare, coach orientation, walking routes and feeder cutoff")
