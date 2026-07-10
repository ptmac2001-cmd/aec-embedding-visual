"""
Training Pair Generation for AEC Embedding Model

Generates contrastive training pairs from collected AEC terms:
1. Term-Definition pairs
2. Synonym/Alias pairs
3. Hierarchical parent-child pairs (curated + ontology hierarchies)
4. Cross-ontology alignment pairs

Outputs: data/processed/pairs.jsonl + eval_pairs.jsonl
"""

import json
import random
from pathlib import Path

DATA_DIR = Path(__file__).parent.parent.parent / "data"
PROCESSED_DIR = DATA_DIR / "processed"

# Manual synonym/alias mappings
SYNONYMS = [
    ("HVAC", "Heating Ventilation and Air Conditioning"),
    ("MEP", "Mechanical Electrical and Plumbing"),
    ("AHU", "Air Handling Unit"),
    ("VAV", "Variable Air Volume"),
    ("CAV", "Constant Air Volume"),
    ("BIM", "Building Information Modeling"),
    ("IFC", "Industry Foundation Classes"),
    ("LOD", "Level of Development"),
    ("CDE", "Common Data Environment"),
    ("COBie", "Construction Operations Building Information Exchange"),
    ("RFI", "Request for Information"),
    ("CPM", "Critical Path Method"),
    ("GC", "General Contractor"),
    ("CM", "Construction Manager"),
    ("CMAR", "Construction Manager at Risk"),
    ("IPD", "Integrated Project Delivery"),
    ("DB", "Design-Build"),
    ("DBB", "Design-Bid-Build"),
    ("GMP", "Guaranteed Maximum Price"),
    ("NTP", "Notice to Proceed"),
    ("CO", "Certificate of Occupancy"),
    ("ADA", "Americans with Disabilities Act"),
    ("OSHA", "Occupational Safety and Health Administration"),
    ("FAR", "Floor Area Ratio"),
    ("GFCI", "Ground Fault Circuit Interrupter"),
    ("AFCI", "Arc Fault Circuit Interrupter"),
    ("UPS", "Uninterruptible Power Supply"),
    ("ATS", "Automatic Transfer Switch"),
    ("MDP", "Main Distribution Panel"),
    ("BAS", "Building Automation System"),
    ("DDC", "Direct Digital Controls"),
    ("VFD", "Variable Frequency Drive"),
    ("EMS", "Energy Management System"),
    ("LEED", "Leadership in Energy and Environmental Design"),
    ("ASHRAE", "American Society of Heating Refrigerating and Air-Conditioning Engineers"),
    ("ASCE", "American Society of Civil Engineers"),
    ("ACI", "American Concrete Institute"),
    ("AISC", "American Institute of Steel Construction"),
    ("ASTM", "American Society for Testing and Materials"),
    ("NFPA", "National Fire Protection Association"),
    ("IBC", "International Building Code"),
    ("NEC", "National Electrical Code"),
    ("UPC", "Uniform Plumbing Code"),
    ("IMC", "International Mechanical Code"),
    ("STC", "Sound Transmission Class"),
    ("COP", "Coefficient of Performance"),
    ("SEER", "Seasonal Energy Efficiency Ratio"),
    ("CFM", "Cubic Feet per Minute"),
    ("GPM", "Gallons per Minute"),
    ("PSI", "Pounds per Square Inch"),
    ("PCF", "Pounds per Cubic Foot"),
    ("KSI", "Kips per Square Inch"),
    ("PSF", "Pounds per Square Foot"),
    ("curtain wall", "exterior glazing system"),
    ("rebar", "reinforcing steel bar"),
    ("formwork", "concrete forms"),
    ("shoring", "temporary support"),
    ("CMU", "Concrete Masonry Unit"),
    ("GWB", "Gypsum Wall Board"),
    ("ACT", "Acoustical Ceiling Tile"),
    ("VCT", "Vinyl Composition Tile"),
    ("TPO", "Thermoplastic Polyolefin roofing membrane"),
    ("EPDM", "Ethylene Propylene Diene Monomer roofing membrane"),
    ("T-bar ceiling", "suspended ceiling grid system"),
    ("soffit", "underside of an architectural element"),
    ("parapet", "low wall at the edge of a roof"),
    ("plenum", "air distribution space above ceiling"),
    ("chase", "concealed space for running pipes and ducts"),
    ("bollard", "short vertical post for protection or traffic control"),
    ("mullion", "vertical bar between window panes"),
    ("transom", "horizontal bar above a door or window"),
    ("sill", "horizontal member at the bottom of a window"),
    ("lintel", "horizontal support above an opening"),
    ("header", "structural member over a door or window opening"),
]

# Hierarchical relationships (parent -> children)
HIERARCHIES = {
    "Concrete": ["Cast-in-Place Concrete", "Precast Concrete", "Reinforced Concrete", "Prestressed Concrete", "Post-Tensioned Concrete"],
    "Structural Steel": ["Steel Beams", "Steel Columns", "Steel Connections", "Steel Bracing", "Steel Decking"],
    "Foundations": ["Spread Footings", "Mat Foundations", "Pile Foundations", "Drilled Shafts", "Grade Beams"],
    "HVAC Systems": ["Air Handling Units", "Chillers", "Boilers", "Cooling Towers", "Fan Coil Units", "VAV Boxes"],
    "Ductwork": ["Supply Ducts", "Return Ducts", "Exhaust Ducts", "Duct Fittings", "Duct Silencers", "Dampers"],
    "Plumbing Fixtures": ["Toilets", "Lavatories", "Sinks", "Urinals", "Bathtubs", "Showers"],
    "Electrical Distribution": ["Switchgear", "Transformers", "Panelboards", "Motor Control Centers", "Bus Ducts"],
    "Lighting": ["LED Fixtures", "Fluorescent Fixtures", "Emergency Lighting", "Exit Signs", "Exterior Lighting"],
    "Roofing": ["Membrane Roofing", "Metal Roofing", "Shingle Roofing", "Green Roofs", "Roof Coatings"],
    "Wall Systems": ["Curtain Walls", "Masonry Walls", "Stud Walls", "Precast Panels", "EIFS"],
    "Flooring": ["Concrete Floors", "Raised Access Floors", "Carpet Tile", "Ceramic Tile", "Resilient Flooring"],
    "Fire Protection": ["Sprinkler Systems", "Standpipe Systems", "Fire Alarm Systems", "Fire Extinguishers", "Smoke Control"],
    "Site Work": ["Grading", "Paving", "Landscaping", "Stormwater Management", "Utilities"],
    "Project Delivery Methods": ["Design-Build", "Design-Bid-Build", "Construction Manager at Risk", "Integrated Project Delivery"],
    "BIM Dimensions": ["3D BIM", "4D BIM", "5D BIM", "6D BIM"],
}

# Cross-ontology mappings (IFC entity -> MasterFormat concept)
CROSS_ONTOLOGY = [
    ("IfcWall", "Masonry", "Wall construction and masonry assemblies"),
    ("IfcBeam", "Structural Steel Framing", "Steel beam members in building frames"),
    ("IfcColumn", "Structural Steel Framing", "Steel column members in building frames"),
    ("IfcSlab", "Cast-in-Place Concrete", "Concrete floor and roof slabs"),
    ("IfcFooting", "Standard Foundations", "Foundation elements including footings"),
    ("IfcPile", "Special Foundations", "Deep foundation pile elements"),
    ("IfcCurtainWall", "Entrances, Storefronts, and Curtain Walls", "Exterior curtain wall systems"),
    ("IfcDoor", "Doors and Frames", "Door assemblies and frames"),
    ("IfcWindow", "Windows", "Window assemblies"),
    ("IfcRoof", "Roof Coverings", "Roofing systems and coverings"),
    ("IfcStair", "Stairs", "Stairway construction"),
    ("IfcDuctSegment", "HVAC Air Distribution", "Ductwork for air distribution"),
    ("IfcPipeSegment", "Plumbing Piping and Pumps", "Piping for plumbing systems"),
    ("IfcChiller", "Central Cooling Equipment", "Chiller units for cooling"),
    ("IfcBoiler", "Central Heating Equipment", "Boiler units for heating"),
    ("IfcCableSegment", "Common Work Results for Electrical", "Electrical cables and conductors"),
    ("IfcLightFixture", "Lighting", "Light fixture assemblies"),
    ("IfcSanitaryTerminal", "Plumbing Fixtures", "Plumbing fixture elements"),
    ("IfcFireSuppressionTerminal", "Fire Suppression", "Fire sprinkler and suppression devices"),
    ("IfcValve", "Common Work Results for Plumbing", "Plumbing valves"),
    ("IfcPump", "Plumbing Piping and Pumps", "Pump equipment"),
    ("IfcFan", "HVAC Air Distribution", "Fan equipment for air movement"),
    ("IfcTransformer", "Medium-Voltage Electrical Distribution", "Electrical transformers"),
    ("IfcSwitchingDevice", "Low-Voltage Electrical Distribution", "Electrical switching devices"),
    ("IfcAirTerminal", "HVAC Air Distribution", "Air terminal devices including diffusers and grilles"),
]


def load_terms() -> list[dict]:
    """Load collected terms from terms.jsonl."""
    terms_path = PROCESSED_DIR / "terms.jsonl"
    if not terms_path.exists():
        raise FileNotFoundError(f"Terms file not found: {terms_path}. Run collect_data.py first.")
    terms = []
    with open(terms_path) as f:
        for line in f:
            terms.append(json.loads(line))
    return terms


def generate_term_definition_pairs(terms: list[dict]) -> list[dict]:
    """Generate (term, definition) pairs."""
    pairs = []
    for term in terms:
        # Uniclass descriptions are synthetic breadcrumbs, not real definitions;
        # its hierarchy is captured by generate_parent_child_pairs instead.
        if term["source"] == "uniclass2015":
            continue
        if term.get("description") and len(term["description"]) > 20:
            pairs.append({
                "anchor": term["text"],
                "positive": term["description"],
                "pair_type": "term_definition",
                "source": term["source"],
            })
    print(f"  Term-definition pairs: {len(pairs)}")
    return pairs


def generate_synonym_pairs() -> list[dict]:
    """Generate synonym/alias pairs."""
    pairs = []
    for short, long in SYNONYMS:
        pairs.append({
            "anchor": short,
            "positive": long,
            "pair_type": "synonym",
            "source": "curated",
        })
        # Also add reverse direction
        pairs.append({
            "anchor": long,
            "positive": short,
            "pair_type": "synonym",
            "source": "curated",
        })
    print(f"  Synonym pairs: {len(pairs)}")
    return pairs


def generate_hierarchy_pairs() -> list[dict]:
    """Generate parent-child hierarchy pairs."""
    pairs = []
    for parent, children in HIERARCHIES.items():
        for child in children:
            pairs.append({
                "anchor": parent,
                "positive": child,
                "pair_type": "hierarchy",
                "source": "curated",
            })
        # Also pair siblings (they are related)
        for i in range(len(children)):
            for j in range(i + 1, len(children)):
                pairs.append({
                    "anchor": children[i],
                    "positive": f"{children[j]} (related to {parent})",
                    "pair_type": "sibling",
                    "source": "curated",
                })
    print(f"  Hierarchy pairs: {len(pairs)}")
    return pairs


def generate_cross_ontology_pairs() -> list[dict]:
    """Generate cross-ontology alignment pairs (IFC <-> MasterFormat)."""
    pairs = []
    for ifc_entity, mf_concept, description in CROSS_ONTOLOGY:
        # IFC name to human-readable
        readable = ifc_entity.replace("Ifc", "")
        readable_spaced = ""
        for i, c in enumerate(readable):
            if c.isupper() and i > 0:
                readable_spaced += " "
            readable_spaced += c

        pairs.append({
            "anchor": readable_spaced,
            "positive": mf_concept,
            "pair_type": "cross_ontology",
            "source": "ifc_masterformat",
        })
        pairs.append({
            "anchor": readable_spaced,
            "positive": description,
            "pair_type": "cross_ontology",
            "source": "ifc_masterformat",
        })
        pairs.append({
            "anchor": mf_concept,
            "positive": description,
            "pair_type": "cross_ontology",
            "source": "ifc_masterformat",
        })
    print(f"  Cross-ontology pairs: {len(pairs)}")
    return pairs


def generate_parent_child_pairs(terms: list[dict]) -> list[dict]:
    """Generate parent-child pairs from ontology hierarchies (IFC, Uniclass)."""
    pairs = []
    for term in terms:
        parent = term.get("parent")
        if parent and parent.lower() != term["text"].lower():
            pairs.append({
                "anchor": term["text"],
                "positive": parent,
                "pair_type": "parent_child",
                "source": term["source"],
            })
    print(f"  Ontology parent-child pairs: {len(pairs)}")
    return pairs


def generate_same_discipline_pairs(terms: list[dict], max_pairs: int = 3000) -> list[dict]:
    """Generate pairs of terms from the same discipline (weak positives)."""
    by_discipline: dict[str, list[dict]] = {}
    for term in terms:
        d = term.get("discipline", "general")
        if d != "general":
            by_discipline.setdefault(d, []).append(term)

    pairs = []
    for discipline, discipline_terms in by_discipline.items():
        if len(discipline_terms) < 2:
            continue
        # Sample random pairs within the discipline
        n = min(max_pairs // len(by_discipline), len(discipline_terms) * 2)
        for _ in range(n):
            a, b = random.sample(discipline_terms, 2)
            pairs.append({
                "anchor": a["text"],
                "positive": b["text"],
                "pair_type": "same_discipline",
                "source": f"discipline_{discipline}",
            })

    print(f"  Same-discipline pairs: {len(pairs)}")
    return pairs


def build_all_pairs(eval_ratio: float = 0.1):
    """Generate all training pairs and split into train/eval."""
    terms = load_terms()
    print(f"Loaded {len(terms)} terms")
    print("\nGenerating training pairs...")

    all_pairs = []
    all_pairs.extend(generate_term_definition_pairs(terms))
    all_pairs.extend(generate_synonym_pairs())
    all_pairs.extend(generate_hierarchy_pairs())
    all_pairs.extend(generate_cross_ontology_pairs())
    all_pairs.extend(generate_parent_child_pairs(terms))
    all_pairs.extend(generate_same_discipline_pairs(terms))

    # Shuffle and split
    random.seed(42)
    random.shuffle(all_pairs)

    split_idx = int(len(all_pairs) * (1 - eval_ratio))
    train_pairs = all_pairs[:split_idx]
    eval_pairs = all_pairs[split_idx:]

    # Save
    train_path = PROCESSED_DIR / "pairs.jsonl"
    eval_path = PROCESSED_DIR / "eval_pairs.jsonl"

    for path, pairs in [(train_path, train_pairs), (eval_path, eval_pairs)]:
        with open(path, "w") as f:
            for pair in pairs:
                f.write(json.dumps(pair) + "\n")

    print(f"\nTotal pairs: {len(all_pairs)}")
    print(f"  Training: {len(train_pairs)} -> {train_path}")
    print(f"  Evaluation: {len(eval_pairs)} -> {eval_path}")

    # Stats by type
    from collections import Counter
    type_counts = Counter(p["pair_type"] for p in all_pairs)
    print("\nBy pair type:")
    for ptype, count in type_counts.most_common():
        print(f"  {ptype}: {count}")


if __name__ == "__main__":
    build_all_pairs()
