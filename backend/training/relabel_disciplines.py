"""
Re-assign disciplines in already-exported data, without retraining or
re-running UMAP.

- Uniclass terms take the discipline of their folder (utils/uniclass_disciplines.csv).
- IFC terms take the discipline of their IFC schema group (utils/ifc_disciplines.csv).
- MasterFormat sections take their division's discipline.
- Every other term keeps its hand-assigned discipline, with legacy keys renamed
  (mep_mechanical -> mechanical, construction_mgmt -> construction, ...).
- Each cluster's dominant discipline is recomputed from its points.

Rewrites, where present:
  frontend/public/data/{umap_2d,umap_3d,clusters}.json
  data/viz/{umap_2d,umap_3d,clusters}.json
  data/processed/terms.jsonl

Usage (from backend/): python3 -m training.relabel_disciplines
"""

import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
from training.collect_data import masterformat_section_discipline
from utils.aec_taxonomy import ifc_discipline, uniclass_discipline

PROJECT_ROOT = Path(__file__).parent.parent.parent

LEGACY_KEYS = {
    "mep_mechanical": "mechanical",
    "mep_electrical": "electrical",
    "mep_plumbing": "plumbing",
    "construction_mgmt": "construction",
}


def relabel(term: dict) -> str:
    source, term_id = term.get("source"), term["id"]
    if source == "uniclass2015":
        return uniclass_discipline(term.get("code") or term_id.removeprefix("uniclass_"))
    if source in ("ifc43", "ifc4_pset"):
        return ifc_discipline(term_id)
    if source == "masterformat" and not term_id.startswith("mf_div_"):
        return masterformat_section_discipline(term_id.removeprefix("mf_").replace("_", " "))
    d = term.get("discipline", "general")
    return LEGACY_KEYS.get(d, d)


def relabel_viz_dir(viz_dir: Path) -> None:
    points_3d = None
    for name in ["umap_2d.json", "umap_3d.json"]:
        path = viz_dir / name
        if not path.exists():
            continue
        points = json.loads(path.read_text())
        for p in points:
            p["discipline"] = relabel(p)
        path.write_text(json.dumps(points))
        print(f"  {path.relative_to(PROJECT_ROOT)}: {len(points)} points")
        if name == "umap_3d.json":
            points_3d = points

    clusters_path = viz_dir / "clusters.json"
    if points_3d is not None and clusters_path.exists():
        by_cluster: dict[int, Counter] = {}
        for p in points_3d:
            if p["cluster"] >= 0:
                by_cluster.setdefault(p["cluster"], Counter())[p["discipline"]] += 1
        clusters = json.loads(clusters_path.read_text())
        for c in clusters:
            counts = by_cluster.get(c["cluster_id"])
            if counts:
                c["discipline"] = counts.most_common(1)[0][0]
        clusters_path.write_text(json.dumps(clusters))
        print(f"  {clusters_path.relative_to(PROJECT_ROOT)}: {len(clusters)} clusters")


def relabel_terms(path: Path) -> None:
    if not path.exists():
        return
    terms = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
    for t in terms:
        t["discipline"] = relabel(t)
    path.write_text("".join(json.dumps(t) + "\n" for t in terms))
    print(f"  {path.relative_to(PROJECT_ROOT)}: {len(terms)} terms")


def main() -> None:
    print("Relabeling disciplines...")
    relabel_viz_dir(PROJECT_ROOT / "frontend" / "public" / "data")
    relabel_viz_dir(PROJECT_ROOT / "data" / "viz")
    relabel_terms(PROJECT_ROOT / "data" / "processed" / "terms.jsonl")

    points = json.loads((PROJECT_ROOT / "frontend" / "public" / "data" / "umap_3d.json").read_text())
    print("\nDisciplines now:")
    for d, n in Counter(p["discipline"] for p in points).most_common():
        print(f"  {d:14} {n:6,}")


if __name__ == "__main__":
    main()
