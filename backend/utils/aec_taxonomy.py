"""AEC discipline assignment from the classification systems' own structure.

Uniclass terms take the discipline of the folder they are filed in
(uniclass_disciplines.csv); IFC terms take the discipline of the IFC schema
group their class is filed in (ifc_disciplines.csv, ifc43_schema_index.json).
"""

import csv
from functools import lru_cache
from pathlib import Path
from typing import Dict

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
