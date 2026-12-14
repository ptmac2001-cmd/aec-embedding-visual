"""AEC discipline classification based on keyword matching and ontology hierarchy."""

import csv
from functools import lru_cache
from pathlib import Path
from typing import Dict, List

DISCIPLINE_KEYWORDS: Dict[str, List[str]] = {
    "structural": [
        "beam", "column", "foundation", "footing", "rebar", "reinforcement",
        "concrete", "steel", "structural", "load", "moment", "shear", "tension",
        "compression", "truss", "girder", "brace", "bracing", "slab", "pile",
        "retaining wall", "seismic", "lateral", "deflection", "stress", "strain",
        "prestress", "post-tension", "rebar", "stirrup", "tendon", "diaphragm",
        "shear wall", "frame", "connection", "weld", "bolt", "anchor",
        "bearing", "pier", "abutment", "deck", "span",
    ],
    "architectural": [
        "curtain wall", "facade", "cladding", "window", "door", "glazing",
        "partition", "ceiling", "floor", "roof", "wall", "finish", "paint",
        "tile", "carpet", "stair", "ramp", "elevator", "escalator", "lobby",
        "atrium", "corridor", "room", "space", "occupancy", "egress",
        "accessibility", "ada", "handrail", "guardrail", "balustrade",
        "mullion", "transom", "sill", "threshold", "weatherstrip", "flashing",
        "membrane", "insulation", "vapor barrier", "air barrier", "skylight",
        "canopy", "awning", "louver", "shutter", "screen", "railing",
    ],
    "mechanical": [
        "hvac", "heating", "ventilation", "air conditioning", "ductwork", "duct",
        "diffuser", "grille", "register", "damper", "vav", "ahu",
        "air handling unit", "chiller", "boiler", "furnace", "heat pump",
        "cooling tower", "condenser", "evaporator", "compressor", "refrigerant",
        "thermostat", "bms", "building management", "fan", "blower", "coil",
        "heat exchanger", "expansion tank", "pump", "mechanical",
    ],
    "electrical": [
        "electrical", "conduit", "wire", "cable", "panel", "panelboard",
        "switchgear", "transformer", "generator", "ups", "busway", "raceway",
        "outlet", "receptacle", "switch", "dimmer", "circuit breaker",
        "disconnect", "motor control", "lighting", "luminaire", "fixture",
        "ballast", "led", "emergency lighting", "exit sign", "fire alarm",
        "power", "voltage", "amperage", "wattage", "grounding", "bonding",
    ],
    "plumbing": [
        "plumbing", "pipe", "piping", "fixture", "faucet", "toilet",
        "urinal", "lavatory", "sink", "drain", "waste", "vent", "sewer",
        "water heater", "backflow", "valve", "check valve", "gate valve",
        "ball valve", "pressure", "flow", "gpm", "water supply",
        "domestic water", "hot water", "cold water", "recirculation",
        "storm drain", "roof drain", "cleanout", "interceptor", "grease trap",
    ],
    "civil": [
        "grading", "excavation", "earthwork", "pavement", "asphalt",
        "concrete pavement", "curb", "gutter", "sidewalk", "stormwater",
        "detention", "retention", "swale", "culvert", "manhole", "catch basin",
        "storm sewer", "sanitary sewer", "utility", "underground", "trench",
        "backfill", "compaction", "geotechnical", "soil", "boring",
        "survey", "topography", "contour", "elevation", "benchmark",
        "right of way", "easement", "setback", "lot", "parcel", "site",
        "erosion control", "silt fence", "retaining", "slope", "grade",
    ],
    "construction": [
        "schedule", "critical path", "gantt", "milestone", "rfi",
        "request for information", "submittal", "shop drawing", "procurement",
        "bid", "estimate", "cost", "budget", "change order", "claim",
        "punch list", "closeout", "commissioning", "substantial completion",
        "certificate of occupancy", "permit", "inspection", "quality control",
        "safety", "osha", "scaffolding", "crane", "formwork", "shoring",
        "sequence", "phasing", "mobilization", "demobilization",
        "subcontractor", "general contractor", "owner", "architect",
    ],
    "bim_digital": [
        "bim", "building information model", "ifc", "revit", "navisworks",
        "lod", "level of development", "level of detail", "clash detection",
        "coordination", "federated model", "model", "3d", "4d", "5d",
        "digital twin", "point cloud", "laser scan", "photogrammetry",
        "gis", "cde", "common data environment", "bcf", "cobie",
        "openbim", "ifc", "gbxml", "energy model", "simulation",
        "parametric", "generative design", "computational design",
    ],
}


def classify_discipline(text: str, source: str = "") -> str:
    """Classify a term/description into an AEC discipline based on keyword matching."""
    text_lower = text.lower()
    source_lower = source.lower()

    scores: Dict[str, int] = {}
    for discipline, keywords in DISCIPLINE_KEYWORDS.items():
        score = 0
        for kw in keywords:
            if kw in text_lower or kw in source_lower:
                # Longer keyword matches are weighted more
                score += len(kw.split())
        if score > 0:
            scores[discipline] = score

    if not scores:
        return "general"

    return max(scores, key=scores.get)


def classify_ifc_entity(entity_name: str, description: str = "") -> str:
    """Classify an IFC entity by its name and description."""
    name_lower = entity_name.lower()

    # IFC-specific prefix mappings
    ifc_prefixes = {
        "ifcstructural": "structural",
        "ifcreinforc": "structural",
        "ifctendon": "structural",
        "ifcbeam": "structural",
        "ifccolumn": "structural",
        "ifcfoundation": "structural",
        "ifcpile": "structural",
        "ifcslab": "structural",
        "ifcwall": "architectural",
        "ifcwindow": "architectural",
        "ifcdoor": "architectural",
        "ifccurtainwall": "architectural",
        "ifcroof": "architectural",
        "ifcstair": "architectural",
        "ifcramp": "architectural",
        "ifcrailing": "architectural",
        "ifcspace": "architectural",
        "ifcductfitting": "mechanical",
        "ifcductsegment": "mechanical",
        "ifcductsilencer": "mechanical",
        "ifcairterm": "mechanical",
        "ifcfan": "mechanical",
        "ifccoil": "mechanical",
        "ifcchiller": "mechanical",
        "ifcboiler": "mechanical",
        "ifccablecarrier": "electrical",
        "ifccablesegment": "electrical",
        "ifcelectricmotor": "electrical",
        "ifcelectricgen": "electrical",
        "ifctransformer": "electrical",
        "ifclamp": "electrical",
        "ifclightfixture": "electrical",
        "ifcswitching": "electrical",
        "ifcpipefitting": "plumbing",
        "ifcpipesegment": "plumbing",
        "ifcvalve": "plumbing",
        "ifcsanitaryterm": "plumbing",
        "ifcfiresuppression": "plumbing",
    }

    for prefix, discipline in ifc_prefixes.items():
        if name_lower.startswith(prefix):
            return discipline

    # Fall back to keyword matching on description. Strip the "Ifc" prefix so
    # the "ifc" keyword doesn't skew every entity toward bim_digital.
    clean_name = entity_name[3:] if name_lower.startswith("ifc") else entity_name
    return classify_discipline(f"{clean_name} {description}")


UNICLASS_DISCIPLINES_CSV = Path(__file__).parent / "uniclass_disciplines.csv"


@lru_cache(maxsize=1)
def _uniclass_rules() -> Dict[str, str]:
    with open(UNICLASS_DISCIPLINES_CSV, newline="") as f:
        return {row["prefix"]: row["discipline"] for row in csv.DictReader(f)}


def uniclass_discipline(code: str) -> str:
    """Discipline of a Uniclass 2015 item, from the folder it is filed in.

    Looks up the most specific prefix of the code (e.g. Pr_60_60_13_04 ->
    pr_60_60) in uniclass_disciplines.csv. Folders, not keywords, decide.
    """
    parts = code.lower().split("_")
    rules = _uniclass_rules()
    for n in range(len(parts), 0, -1):
        discipline = rules.get("_".join(parts[:n]))
        if discipline:
            return discipline
    return "general"


IFC_DISCIPLINES_CSV = Path(__file__).parent / "ifc_disciplines.csv"
IFC_SCHEMA_INDEX = Path(__file__).parent / "ifc43_schema_index.json"


@lru_cache(maxsize=1)
def _ifc_tables():
    import json

    index = json.loads(IFC_SCHEMA_INDEX.read_text())
    with open(IFC_DISCIPLINES_CSV, newline="") as f:
        rules = {row["name"]: row["discipline"] for row in csv.DictReader(f)}
    entities = {name.lower(): name for name in index["entities"]}
    return {
        "rules": rules,
        "entity_schema": index["entities"],
        "pset_schema": index["property_sets"],
        "entities": entities,
        "entities_bare": {k[3:]: v for k, v in entities.items()},  # "airterminal" -> IfcAirTerminal
        "psets": {name.lower(): name for name in index["property_sets"]},
    }


def _longest_prefix(text: str, table: Dict[str, str]):
    best = max((k for k in table if text.startswith(k)), key=len, default=None)
    return table[best] if best else None


def _ifc_entity_discipline(t, entity: str, predefined: str = "") -> str:
    if entity.endswith("Type") and entity[:-4] in t["entity_schema"]:
        entity = entity[:-4]  # IfcBeamType -> IfcBeam
    rules = t["rules"]
    return (
        (predefined and rules.get(f"{entity}.{predefined.upper()}"))
        or rules.get(entity)
        or rules.get(t["entity_schema"][entity], "general")
    )


def ifc_discipline(term_id: str) -> str:
    """Discipline of an IFC class, predefined type or property set.

    IFC files every class and property set into a schema group (HVAC domain,
    shared building elements, ...), taken from buildingSMART's IFC 4.3 docs
    (ifc43_schema_index.json). ifc_disciplines.csv maps those groups to
    disciplines, with overrides for individual classes and predefined types.
    The most specific row wins: Class.PREDEFINED, then Class, then its group.

    Property sets follow the class they describe (Pset_BeamCommon -> IfcBeam)
    when that class is in the same group; otherwise they follow the group they
    are filed in. Exception: sets filed under the Rail domain that describe a
    class from another domain (e.g. rail cables -> IfcCableSegment) follow it.
    """
    t = _ifc_tables()
    key = term_id.lower().removeprefix("ifc_")

    if key.startswith(("pset_", "qto_")):
        # Curated pset terms carry a property suffix: pset_wallcommon_firerating
        pset = t["psets"].get(key) or _longest_prefix(key, t["psets"])
        filed = t["pset_schema"][pset] if pset else None
        body = key.split("_", 1)[1]
        entity = _longest_prefix(body, t["entities_bare"])
        entity_group = t["entity_schema"][entity] if entity else None
        rail_borrow = filed == "IfcRailDomain" and entity_group and entity_group.endswith("Domain")
        if entity and (filed is None or rail_borrow or entity_group == filed):
            rest = body[len(entity) - 3:]
            predefined = rest[4:] if rest.startswith("type") else ""
            return _ifc_entity_discipline(t, entity, predefined)
        return t["rules"].get(filed, "general") if filed else "general"

    entity = t["entities"].get(key) or _longest_prefix(key, t["entities"])
    if not entity:
        return "general"
    return _ifc_entity_discipline(t, entity, key[len(entity):])
