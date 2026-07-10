"""
AEC Data Collection Script

Collects domain terms and definitions from public sources:
1. IFC 4.3 schema classes with official definitions (via bSDD API)
2. Uniclass 2015 classification tables, ~14k items with hierarchy (via bSDD API)
3. OmniClass / MasterFormat / UniFormat classification tables (curated)
4. Curated AEC glossary terms

Outputs: data/processed/terms.jsonl
"""

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
from utils.aec_taxonomy import classify_discipline, classify_ifc_entity
from training.bsdd import (
    IFC_43_URI,
    UNICLASS_URI,
    fetch_class_definitions,
    fetch_dictionary_classes,
)

DATA_DIR = Path(__file__).parent.parent.parent / "data"
RAW_DIR = DATA_DIR / "raw"
PROCESSED_DIR = DATA_DIR / "processed"


def ensure_dirs():
    for d in [RAW_DIR, PROCESSED_DIR]:
        d.mkdir(parents=True, exist_ok=True)
    for sub in ["ifc", "uniclass", "glossaries"]:
        (RAW_DIR / sub).mkdir(exist_ok=True)


# ---------------------------------------------------------------------------
# 1. IFC 4.3 classes from bSDD (official buildingSMART definitions)
# ---------------------------------------------------------------------------

# Enum-value leaf classes end in an all-caps token (e.g. IfcActionRequestEMAIL).
ENUM_SUFFIX = re.compile(r"[A-Z0-9_]{3,}$")


def collect_ifc_bsdd_terms() -> list:
    """Collect all IFC 4.3 classes with full definitions from the bSDD API."""
    classes = fetch_dictionary_classes(IFC_43_URI, RAW_DIR / "ifc" / "bsdd_classes.json")

    # Drop generic enum placeholders
    classes = [
        c for c in classes
        if not c["code"].endswith(("USERDEFINED", "NOTDEFINED"))
    ]

    definitions = fetch_class_definitions(
        [c["uri"] for c in classes],
        RAW_DIR / "ifc" / "bsdd_definitions.json",
    )

    by_code = {c["code"]: c for c in classes}
    terms = []
    for c in classes:
        code, name = c["code"], c["name"]
        parent = by_code.get(c.get("parentClassCode", ""))

        # Give bare enum names ("Email") context from their parent class
        if ENUM_SUFFIX.search(code) and parent:
            text = f"{parent['name']}: {name}"
        else:
            text = name

        definition = definitions.get(c["uri"]) or c.get("descriptionPart", "")
        terms.append({
            "id": f"ifc_{code.lower()}",
            "text": text,
            "description": definition,
            "source": "ifc43",
            "discipline": classify_ifc_entity(code, definition),
            "category": "building_element",
            "ifc_entity": code,
            "parent": parent["name"] if parent else None,
        })

    print(f"  IFC 4.3 (bSDD): collected {len(terms)} terms")
    return terms


# ---------------------------------------------------------------------------
# 1b. Uniclass 2015 classification tables from bSDD
# ---------------------------------------------------------------------------

UNICLASS_TABLES = {
    "Ac": "Activities",
    "Co": "Complexes",
    "En": "Entities",
    "SL": "Spaces and locations",
    "EF": "Elements and functions",
    "Ss": "Systems",
    "Pr": "Products",
    "TE": "Tools and equipment",
    "PM": "Project management",
    "Ro": "Roles",
    "RK": "Risk",
    "Ma": "Materials",
    "PC": "Properties and characteristics",
    "FI": "Form of information",
    "Zz": "CAD",
}


def collect_uniclass_terms() -> list:
    """Collect Uniclass 2015 items (names + hierarchy) from the bSDD API."""
    classes = fetch_dictionary_classes(UNICLASS_URI, RAW_DIR / "uniclass" / "bsdd_classes.json")
    by_code = {c["code"]: c for c in classes}

    terms = []
    for c in classes:
        code, name = c["code"], c["name"]
        table = UNICLASS_TABLES.get(code.split("_")[0], "General")

        # Walk the parent chain to build a breadcrumb for context
        chain = []
        parent_code = c.get("parentClassCode")
        while parent_code and parent_code in by_code:
            chain.append(by_code[parent_code]["name"])
            parent_code = by_code[parent_code].get("parentClassCode")
        chain.reverse()

        breadcrumb = " > ".join(chain + [name])
        terms.append({
            "id": f"uniclass_{code.lower()}",
            "text": name,
            "description": f"Uniclass {code} ({table}): {breadcrumb}",
            "source": "uniclass2015",
            "discipline": classify_discipline(f"{name} {' '.join(chain)} {table}"),
            "category": table.lower().replace(" ", "_"),
            "code": code,
            "parent": chain[-1] if chain else None,
        })

    print(f"  Uniclass 2015 (bSDD): collected {len(terms)} terms")
    return terms


# Common IFC Property Sets
IFC_PROPERTY_SETS = {
    "Pset_WallCommon": {
        "description": "Common properties for wall elements",
        "properties": {
            "Reference": "Reference identification for the wall type",
            "Status": "Construction status of the wall (new, existing, demolition, temporary)",
            "AcousticRating": "Sound transmission class (STC) or sound reduction index",
            "FireRating": "Fire resistance rating of the wall assembly",
            "Combustible": "Whether the wall material is combustible",
            "SurfaceSpreadOfFlame": "Rate of fire spread across the wall surface",
            "ThermalTransmittance": "U-value: rate of heat transfer through the wall",
            "IsExternal": "Whether the wall is an exterior wall",
            "LoadBearing": "Whether the wall carries structural loads",
            "ExtendToStructure": "Whether the wall extends to the structural slab above",
        },
    },
    "Pset_BeamCommon": {
        "description": "Common properties for beam elements",
        "properties": {
            "Reference": "Reference identification for the beam type",
            "Status": "Construction status (new, existing, demolition, temporary)",
            "Span": "Clear span length of the beam",
            "Slope": "Slope angle of the beam from horizontal",
            "LoadBearing": "Whether the beam carries structural loads",
            "IsExternal": "Whether the beam is exposed to exterior conditions",
            "FireRating": "Fire resistance rating of the beam",
        },
    },
    "Pset_ColumnCommon": {
        "description": "Common properties for column elements",
        "properties": {
            "Reference": "Reference identification for the column type",
            "Status": "Construction status (new, existing, demolition, temporary)",
            "Slope": "Inclination angle of the column from vertical",
            "LoadBearing": "Whether the column carries structural loads",
            "IsExternal": "Whether the column is exposed to exterior conditions",
            "FireRating": "Fire resistance rating of the column",
        },
    },
    "Pset_SlabCommon": {
        "description": "Common properties for slab elements",
        "properties": {
            "Reference": "Reference identification for the slab type",
            "Status": "Construction status (new, existing, demolition, temporary)",
            "AcousticRating": "Impact sound insulation or airborne sound rating",
            "FireRating": "Fire resistance rating of the slab assembly",
            "PitchAngle": "Angle of slope for the slab surface",
            "ThermalTransmittance": "U-value for heat transfer through the slab",
            "IsExternal": "Whether the slab is exposed to exterior conditions",
            "LoadBearing": "Whether the slab carries structural loads",
        },
    },
    "Pset_DoorCommon": {
        "description": "Common properties for door elements",
        "properties": {
            "Reference": "Reference identification for the door type",
            "FireRating": "Fire resistance rating of the door",
            "AcousticRating": "Sound transmission class of the door",
            "SecurityRating": "Physical security rating of the door",
            "IsExternal": "Whether the door is an exterior door",
            "Infiltration": "Rate of air leakage through the door",
            "ThermalTransmittance": "U-value for the door assembly",
            "GlazingAreaFraction": "Percentage of the door that is glazed",
            "HandicapAccessible": "Whether the door meets accessibility requirements",
            "FireExit": "Whether the door is designated as a fire exit",
            "SelfClosing": "Whether the door has a self-closing mechanism",
            "SmokeStop": "Whether the door prevents smoke passage",
        },
    },
    "Pset_SpaceCommon": {
        "description": "Common properties for space elements",
        "properties": {
            "Reference": "Reference identification for the space type",
            "IsExternal": "Whether the space is an outdoor space",
            "GrossPlannedArea": "Total planned floor area including walls",
            "NetPlannedArea": "Usable planned floor area excluding walls",
            "PubliclyAccessible": "Whether the space is accessible to the public",
            "HandicapAccessible": "Whether the space meets accessibility requirements",
        },
    },
}


def collect_ifc_pset_terms() -> list[dict]:
    """Collect terms from curated IFC property sets."""
    terms = []

    for pset_name, pset_data in IFC_PROPERTY_SETS.items():
        readable = pset_name.replace("Pset_", "").replace("Common", " Common Properties")
        terms.append({
            "id": f"ifc_{pset_name.lower()}",
            "text": readable,
            "description": pset_data["description"],
            "source": "ifc4_pset",
            "discipline": classify_discipline(readable + " " + pset_data["description"]),
            "category": "property_set",
        })

        for prop_name, prop_desc in pset_data["properties"].items():
            prop_readable = ""
            for i, c in enumerate(prop_name):
                if c.isupper() and i > 0:
                    prop_readable += " "
                prop_readable += c

            terms.append({
                "id": f"ifc_{pset_name.lower()}_{prop_name.lower()}",
                "text": f"{prop_readable} ({readable.split()[0]})",
                "description": prop_desc,
                "source": "ifc4_pset",
                "discipline": classify_discipline(prop_desc + " " + readable),
                "category": "property",
            })

    print(f"  IFC property sets: collected {len(terms)} terms")
    return terms


# ---------------------------------------------------------------------------
# 2. OmniClass / MasterFormat / UniFormat Tables
# ---------------------------------------------------------------------------

MASTERFORMAT_DIVISIONS = {
    "00": ("Procurement and Contracting Requirements", "construction_mgmt"),
    "01": ("General Requirements", "construction_mgmt"),
    "02": ("Existing Conditions", "civil"),
    "03": ("Concrete", "structural"),
    "04": ("Masonry", "structural"),
    "05": ("Metals", "structural"),
    "06": ("Wood, Plastics, and Composites", "structural"),
    "07": ("Thermal and Moisture Protection", "architectural"),
    "08": ("Openings", "architectural"),
    "09": ("Finishes", "architectural"),
    "10": ("Specialties", "architectural"),
    "11": ("Equipment", "architectural"),
    "12": ("Furnishings", "architectural"),
    "13": ("Special Construction", "architectural"),
    "14": ("Conveying Equipment", "architectural"),
    "21": ("Fire Suppression", "mep_plumbing"),
    "22": ("Plumbing", "mep_plumbing"),
    "23": ("Heating, Ventilating, and Air Conditioning (HVAC)", "mep_mechanical"),
    "25": ("Integrated Automation", "mep_electrical"),
    "26": ("Electrical", "mep_electrical"),
    "27": ("Communications", "mep_electrical"),
    "28": ("Electronic Safety and Security", "mep_electrical"),
    "31": ("Earthwork", "civil"),
    "32": ("Exterior Improvements", "civil"),
    "33": ("Utilities", "civil"),
    "34": ("Transportation", "civil"),
    "35": ("Waterway and Marine Construction", "civil"),
    "40": ("Process Integration", "mep_mechanical"),
    "41": ("Material Processing and Handling Equipment", "construction_mgmt"),
    "42": ("Process Heating, Cooling, and Drying Equipment", "mep_mechanical"),
    "43": ("Process Gas and Liquid Handling", "mep_mechanical"),
    "44": ("Pollution and Waste Control Equipment", "civil"),
    "46": ("Water and Wastewater Equipment", "civil"),
    "48": ("Electrical Power Generation", "mep_electrical"),
}

MASTERFORMAT_SECTIONS = {
    # Division 03 - Concrete
    "03 10 00": ("Concrete Forming and Accessories", "Formwork systems, form ties, and form accessories for casting concrete"),
    "03 20 00": ("Concrete Reinforcing", "Reinforcing steel bars, welded wire reinforcement, and fiber reinforcing"),
    "03 30 00": ("Cast-in-Place Concrete", "Structural concrete placed at the construction site using formwork"),
    "03 40 00": ("Precast Concrete", "Concrete members cast in a factory and transported to site"),
    "03 50 00": ("Cast Decks and Underlayment", "Cementitious floor toppings and lightweight concrete fill"),
    "03 60 00": ("Grouting", "Cementitious, chemical, and epoxy grouts for filling voids"),
    # Division 05 - Metals
    "05 10 00": ("Structural Metal Framing", "Structural steel beams, columns, and connections"),
    "05 12 00": ("Structural Steel Framing", "Hot-rolled steel shapes for building frames"),
    "05 20 00": ("Metal Joists", "Open-web steel joists for floor and roof framing"),
    "05 30 00": ("Metal Decking", "Steel deck for composite floor and roof systems"),
    "05 40 00": ("Cold-Formed Metal Framing", "Light-gauge steel studs and track"),
    "05 50 00": ("Metal Fabrications", "Miscellaneous steel items including stairs and railings"),
    # Division 07 - Thermal and Moisture Protection
    "07 10 00": ("Dampproofing and Waterproofing", "Materials and systems to prevent water intrusion"),
    "07 20 00": ("Thermal Protection", "Insulation materials for walls, roofs, and floors"),
    "07 40 00": ("Roofing and Siding Panels", "Metal and composite panels for roofing and wall cladding"),
    "07 50 00": ("Membrane Roofing", "Single-ply and built-up roofing membrane systems"),
    "07 60 00": ("Flashing and Sheet Metal", "Metal flashings, copings, and sheet metal work"),
    "07 70 00": ("Roof and Wall Specialties and Accessories", "Roof hatches, vents, and snow guards"),
    "07 80 00": ("Fire and Smoke Protection", "Firestopping, fire barriers, and smoke seals"),
    "07 90 00": ("Joint Protection", "Sealants, joint fillers, and expansion joint covers"),
    # Division 08 - Openings
    "08 10 00": ("Doors and Frames", "Metal, wood, and specialty door assemblies"),
    "08 30 00": ("Specialty Doors and Frames", "Overhead doors, sliding doors, and access doors"),
    "08 40 00": ("Entrances, Storefronts, and Curtain Walls", "Aluminum-framed glazing systems"),
    "08 50 00": ("Windows", "Fixed, operable, and specialty window assemblies"),
    "08 60 00": ("Roof Windows and Skylights", "Glazed openings in roof assemblies"),
    "08 70 00": ("Hardware", "Door hardware including hinges, locks, and closers"),
    "08 80 00": ("Glazing", "Glass types and glazing systems"),
    # Division 09 - Finishes
    "09 20 00": ("Plaster and Gypsum Board", "Drywall, plaster, and stucco wall and ceiling systems"),
    "09 30 00": ("Tiling", "Ceramic, porcelain, and stone tile installations"),
    "09 50 00": ("Ceilings", "Acoustical ceiling tiles, suspended ceiling grids"),
    "09 60 00": ("Flooring", "Resilient, wood, and specialty floor coverings"),
    "09 70 00": ("Wall Finishes", "Wall coverings, paint, and special coatings"),
    "09 90 00": ("Painting and Coating", "Interior and exterior paint and protective coatings"),
    # Division 22 - Plumbing
    "22 05 00": ("Common Work Results for Plumbing", "Piping, valves, and supports common to plumbing systems"),
    "22 10 00": ("Plumbing Piping and Pumps", "Water supply and drainage piping"),
    "22 30 00": ("Plumbing Equipment", "Water heaters, tanks, and treatment equipment"),
    "22 40 00": ("Plumbing Fixtures", "Toilets, sinks, faucets, and accessories"),
    # Division 23 - HVAC
    "23 05 00": ("Common Work Results for HVAC", "Ductwork, piping, and controls common to HVAC"),
    "23 20 00": ("HVAC Piping and Pumps", "Hydronic piping, pumps, and expansion tanks"),
    "23 30 00": ("HVAC Air Distribution", "Ductwork, dampers, and air terminal devices"),
    "23 40 00": ("HVAC Air Cleaning Devices", "Filters and air purification equipment"),
    "23 50 00": ("Central Heating Equipment", "Boilers, furnaces, and heating coils"),
    "23 60 00": ("Central Cooling Equipment", "Chillers, cooling towers, and condensing units"),
    "23 70 00": ("Central HVAC Equipment", "Air handling units, packaged units, and heat pumps"),
    "23 80 00": ("Decentralized HVAC Equipment", "Fan coil units, unit heaters, and split systems"),
    # Division 26 - Electrical
    "26 05 00": ("Common Work Results for Electrical", "Raceways, conductors, and grounding"),
    "26 10 00": ("Medium-Voltage Electrical Distribution", "Switchgear and transformers above 600V"),
    "26 20 00": ("Low-Voltage Electrical Distribution", "Panelboards, switchboards, and busways"),
    "26 30 00": ("Facility Electrical Power Generating and Storing Equipment", "Generators and UPS systems"),
    "26 40 00": ("Electrical and Cathodic Protection", "Lightning protection and cathodic systems"),
    "26 50 00": ("Lighting", "Interior and exterior lighting fixtures and controls"),
    # Division 31 - Earthwork
    "31 10 00": ("Site Clearing", "Demolition, tree removal, and site preparation"),
    "31 20 00": ("Earth Moving", "Excavation, grading, and fill operations"),
    "31 30 00": ("Earthwork Methods", "Soil stabilization, ground improvement"),
    "31 40 00": ("Shoring and Underpinning", "Temporary earth retention and foundation support"),
    "31 50 00": ("Excavation Support and Protection", "Sheet piling, soldier piles, and tiebacks"),
    "31 60 00": ("Special Foundations and Load-Bearing Elements", "Piles, caissons, and ground anchors"),
    # Division 32 - Exterior Improvements
    "32 10 00": ("Bases, Ballasts, and Paving", "Asphalt, concrete, and unit paving"),
    "32 30 00": ("Site Improvements", "Fences, gates, and site furnishings"),
    "32 70 00": ("Wetlands", "Constructed wetlands and bioswales"),
    "32 80 00": ("Irrigation", "Landscape irrigation systems"),
    "32 90 00": ("Planting", "Trees, shrubs, and ground cover"),
    # Division 33 - Utilities
    "33 10 00": ("Water Utilities", "Water distribution piping and appurtenances"),
    "33 30 00": ("Sanitary Sewerage", "Gravity and pressure sewer systems"),
    "33 40 00": ("Storm Drainage", "Storm sewer piping and detention systems"),
    "33 70 00": ("Electrical Utilities", "Underground electrical distribution"),
}

UNIFORMAT_LEVELS = {
    "A": ("Substructure", "civil"),
    "A10": ("Foundations", "structural"),
    "A1010": ("Standard Foundations", "structural"),
    "A1020": ("Special Foundations", "structural"),
    "A1030": ("Slab on Grade", "structural"),
    "A20": ("Basement Construction", "structural"),
    "B": ("Shell", "architectural"),
    "B10": ("Superstructure", "structural"),
    "B1010": ("Floor Construction", "structural"),
    "B1020": ("Roof Construction", "structural"),
    "B20": ("Exterior Enclosure", "architectural"),
    "B2010": ("Exterior Walls", "architectural"),
    "B2020": ("Exterior Windows", "architectural"),
    "B2030": ("Exterior Doors", "architectural"),
    "B30": ("Roofing", "architectural"),
    "B3010": ("Roof Coverings", "architectural"),
    "B3020": ("Roof Openings", "architectural"),
    "C": ("Interiors", "architectural"),
    "C10": ("Interior Construction", "architectural"),
    "C1010": ("Partitions", "architectural"),
    "C1020": ("Interior Doors", "architectural"),
    "C1030": ("Fittings", "architectural"),
    "C20": ("Stairs", "architectural"),
    "C30": ("Interior Finishes", "architectural"),
    "C3010": ("Wall Finishes", "architectural"),
    "C3020": ("Floor Finishes", "architectural"),
    "C3030": ("Ceiling Finishes", "architectural"),
    "D": ("Services", "mep_mechanical"),
    "D10": ("Conveying", "architectural"),
    "D1010": ("Elevators and Lifts", "architectural"),
    "D20": ("Plumbing", "mep_plumbing"),
    "D2010": ("Plumbing Fixtures", "mep_plumbing"),
    "D2020": ("Domestic Water Distribution", "mep_plumbing"),
    "D2030": ("Sanitary Waste", "mep_plumbing"),
    "D2040": ("Rain Water Drainage", "mep_plumbing"),
    "D30": ("HVAC", "mep_mechanical"),
    "D3010": ("Energy Supply", "mep_mechanical"),
    "D3020": ("Heat Generating Systems", "mep_mechanical"),
    "D3030": ("Cooling Generating Systems", "mep_mechanical"),
    "D3040": ("Distribution Systems", "mep_mechanical"),
    "D3050": ("Terminal and Package Units", "mep_mechanical"),
    "D3060": ("Controls and Instrumentation", "mep_mechanical"),
    "D40": ("Fire Protection", "mep_plumbing"),
    "D4010": ("Sprinklers", "mep_plumbing"),
    "D4020": ("Standpipes", "mep_plumbing"),
    "D50": ("Electrical", "mep_electrical"),
    "D5010": ("Electrical Service and Distribution", "mep_electrical"),
    "D5020": ("Lighting and Branch Wiring", "mep_electrical"),
    "D5030": ("Communications and Security", "mep_electrical"),
    "E": ("Equipment and Furnishings", "architectural"),
    "F": ("Special Construction and Demolition", "construction_mgmt"),
    "G": ("Building Sitework", "civil"),
    "G10": ("Site Preparation", "civil"),
    "G20": ("Site Improvements", "civil"),
    "G30": ("Site Mechanical Utilities", "civil"),
    "G40": ("Site Electrical Utilities", "civil"),
    "G90": ("Other Site Construction", "civil"),
}

OMNICLASS_TABLES = {
    # Table 21 - Elements (selected entries)
    "21-01": ("Substructure", "structural"),
    "21-02": ("Shell", "architectural"),
    "21-03": ("Interiors", "architectural"),
    "21-04": ("Services", "mep_mechanical"),
    "21-05": ("Equipment and Furnishings", "architectural"),
    "21-06": ("Special Construction and Demolition", "construction_mgmt"),
    "21-07": ("Sitework", "civil"),
    # Table 22 - Work Results
    "22-03": ("Concrete", "structural"),
    "22-04": ("Masonry", "structural"),
    "22-05": ("Metals", "structural"),
    "22-07": ("Thermal and Moisture Protection", "architectural"),
    "22-08": ("Openings", "architectural"),
    "22-09": ("Finishes", "architectural"),
    "22-22": ("Plumbing", "mep_plumbing"),
    "22-23": ("HVAC", "mep_mechanical"),
    "22-26": ("Electrical", "mep_electrical"),
    "22-31": ("Earthwork", "civil"),
    "22-32": ("Exterior Improvements", "civil"),
    "22-33": ("Utilities", "civil"),
    # Table 23 - Products
    "23-11 00 00": ("Concrete", "structural"),
    "23-13 00 00": ("Structural and Miscellaneous Steel", "structural"),
    "23-13 11 00": ("Curtain Walls", "architectural"),
    "23-13 13 00": ("Structural Steel Beams", "structural"),
    "23-13 15 00": ("Structural Steel Columns", "structural"),
    "23-17 00 00": ("Doors", "architectural"),
    "23-17 11 00": ("Swinging Doors", "architectural"),
    "23-17 13 00": ("Sliding Doors", "architectural"),
    "23-19 00 00": ("Windows", "architectural"),
    "23-21 00 00": ("HVAC Equipment", "mep_mechanical"),
    "23-21 11 00": ("Air Handling Units", "mep_mechanical"),
    "23-21 13 00": ("Chillers", "mep_mechanical"),
    "23-21 15 00": ("Boilers", "mep_mechanical"),
    "23-21 17 00": ("Cooling Towers", "mep_mechanical"),
    "23-23 00 00": ("Plumbing Fixtures", "mep_plumbing"),
    "23-23 11 00": ("Water Closets", "mep_plumbing"),
    "23-23 13 00": ("Lavatories", "mep_plumbing"),
    "23-25 00 00": ("Electrical Distribution Equipment", "mep_electrical"),
    "23-25 11 00": ("Transformers", "mep_electrical"),
    "23-25 13 00": ("Panelboards", "mep_electrical"),
    "23-27 00 00": ("Lighting Fixtures", "mep_electrical"),
    "23-29 00 00": ("Fire Protection Equipment", "mep_plumbing"),
    "23-29 11 00": ("Sprinkler Heads", "mep_plumbing"),
    # Table 33 - Disciplines
    "33-11": ("Architecture", "architectural"),
    "33-21": ("Civil Engineering", "civil"),
    "33-23": ("Electrical Engineering", "mep_electrical"),
    "33-25": ("Mechanical Engineering", "mep_mechanical"),
    "33-27": ("Structural Engineering", "structural"),
    "33-31": ("Construction Management", "construction_mgmt"),
    "33-41": ("Facility Management", "construction_mgmt"),
    "33-43": ("Project Management", "construction_mgmt"),
}


def collect_classification_terms() -> list[dict]:
    """Collect terms from MasterFormat, UniFormat, and OmniClass."""
    terms = []

    # MasterFormat divisions
    for div_num, (title, discipline) in MASTERFORMAT_DIVISIONS.items():
        terms.append({
            "id": f"mf_div_{div_num}",
            "text": f"Division {div_num} - {title}",
            "description": f"MasterFormat Division {div_num}: {title}",
            "source": "masterformat",
            "discipline": discipline,
            "category": "division",
        })

    # MasterFormat sections
    for section_num, (title, description) in MASTERFORMAT_SECTIONS.items():
        discipline = classify_discipline(f"{title} {description}")
        terms.append({
            "id": f"mf_{section_num.replace(' ', '_')}",
            "text": title,
            "description": description,
            "source": "masterformat",
            "discipline": discipline,
            "category": "section",
        })

    # UniFormat
    for code, (title, discipline) in UNIFORMAT_LEVELS.items():
        terms.append({
            "id": f"uf_{code.lower()}",
            "text": title,
            "description": f"UniFormat {code}: {title}",
            "source": "uniformat",
            "discipline": discipline,
            "category": "element",
        })

    # OmniClass
    for code, (title, discipline) in OMNICLASS_TABLES.items():
        terms.append({
            "id": f"oc_{code.replace(' ', '_').replace('-', '_')}",
            "text": title,
            "description": f"OmniClass {code}: {title}",
            "source": "omniclass",
            "discipline": discipline,
            "category": "classification",
        })

    print(f"  Classifications: collected {len(terms)} terms")
    return terms


# ---------------------------------------------------------------------------
# 3. AEC Glossary Terms (curated)
# ---------------------------------------------------------------------------

AEC_GLOSSARY = {
    # Structural terms
    "Dead Load": ("The permanent static weight of a building including its structure, walls, floors, and fixed equipment.", "structural"),
    "Live Load": ("Variable loads due to occupancy, furniture, people, and movable equipment.", "structural"),
    "Lateral Load": ("Horizontal forces acting on a structure, including wind and seismic loads.", "structural"),
    "Moment Frame": ("A structural frame that resists lateral loads through rigid connections between beams and columns.", "structural"),
    "Braced Frame": ("A structural frame that resists lateral loads through diagonal bracing members.", "structural"),
    "Shear Wall": ("A vertical structural element that resists lateral forces in the plane of the wall.", "structural"),
    "Diaphragm": ("A horizontal structural element (floor or roof) that transfers lateral forces to vertical resisting elements.", "structural"),
    "Reinforced Concrete": ("Concrete with embedded steel reinforcement to resist tension and compression forces.", "structural"),
    "Prestressed Concrete": ("Concrete in which internal stresses are introduced to counteract service load stresses.", "structural"),
    "Post-Tensioned Concrete": ("Prestressed concrete where tendons are stressed after the concrete has hardened.", "structural"),
    "Steel Connection": ("The assembly of plates, bolts, and welds that joins structural steel members.", "structural"),
    "Moment Connection": ("A rigid connection that transfers bending moments between structural members.", "structural"),
    "Base Plate": ("A steel plate at the bottom of a column that distributes loads to the foundation.", "structural"),
    "Anchor Bolt": ("A bolt embedded in concrete to secure structural steel columns to foundations.", "structural"),
    "Web Stiffener": ("A plate welded to a beam web to prevent buckling under concentrated loads.", "structural"),

    # Architectural terms
    "Building Envelope": ("The physical separator between the conditioned interior and unconditioned exterior of a building.", "architectural"),
    "Curtain Wall System": ("A non-structural exterior wall system typically made of aluminum frames and glass panels.", "architectural"),
    "Rain Screen": ("A cladding system with an air cavity behind the outer skin that manages water infiltration.", "architectural"),
    "Vapor Barrier": ("A material that resists the diffusion of water vapor through building assemblies.", "architectural"),
    "Air Barrier": ("A continuous material or assembly that prevents uncontrolled air leakage through the building envelope.", "architectural"),
    "Thermal Bridge": ("A building component that has significantly higher thermal conductivity than surrounding materials, creating a path for heat flow.", "architectural"),
    "R-Value": ("A measure of thermal resistance. Higher values indicate better insulating performance.", "architectural"),
    "U-Value": ("The rate of heat transfer through a building assembly. Lower values indicate better insulating performance.", "architectural"),
    "Fenestration": ("Openings in the building envelope including windows, doors, and skylights.", "architectural"),
    "Egress": ("A continuous and unobstructed path of travel from any point in a building to a public way.", "architectural"),
    "ADA Compliance": ("Conformance with the Americans with Disabilities Act requirements for accessible design.", "architectural"),
    "Fire Rating": ("The duration in hours that a building assembly can withstand fire exposure while maintaining structural integrity.", "architectural"),
    "Occupancy Classification": ("A designation that classifies a building by its intended use and occupant characteristics.", "architectural"),
    "Floor Area Ratio (FAR)": ("The ratio of total building floor area to the area of the lot on which it is built.", "architectural"),
    "Setback": ("The minimum required distance between a building and a property line.", "architectural"),

    # HVAC terms
    "Air Handling Unit (AHU)": ("A large HVAC unit that conditions and circulates air through a ductwork system.", "mep_mechanical"),
    "Variable Air Volume (VAV)": ("An HVAC system that varies the airflow rate to each zone to maintain comfort conditions.", "mep_mechanical"),
    "Constant Air Volume (CAV)": ("An HVAC system that supplies a constant airflow rate regardless of thermal load.", "mep_mechanical"),
    "Chilled Water System": ("A cooling system that uses chilled water distributed through pipes to cool air in air handling units.", "mep_mechanical"),
    "Hot Water System": ("A heating system that distributes heated water through pipes to heating coils and radiators.", "mep_mechanical"),
    "Refrigerant": ("A chemical compound used in refrigeration cycles to absorb and release heat.", "mep_mechanical"),
    "Coefficient of Performance (COP)": ("The ratio of useful heating or cooling provided to work required by a heat pump or chiller.", "mep_mechanical"),
    "SEER Rating": ("Seasonal Energy Efficiency Ratio, measuring cooling efficiency over a cooling season.", "mep_mechanical"),
    "Supply Air": ("Conditioned air delivered from an HVAC system to occupied spaces.", "mep_mechanical"),
    "Return Air": ("Air drawn from conditioned spaces back to the HVAC system for reconditioning.", "mep_mechanical"),
    "Outside Air": ("Fresh outdoor air brought into an HVAC system for ventilation.", "mep_mechanical"),
    "Economizer": ("A device that uses outside air for free cooling when outdoor conditions are favorable.", "mep_mechanical"),
    "Enthalpy": ("The total heat content of air, including both sensible and latent heat.", "mep_mechanical"),
    "Psychrometric Chart": ("A graphical representation of the thermodynamic properties of moist air.", "mep_mechanical"),
    "Ductwork": ("A system of conduits that convey air from HVAC equipment to occupied spaces.", "mep_mechanical"),
    "Diffuser": ("An air distribution device that disperses supply air in a desired pattern.", "mep_mechanical"),
    "Damper": ("A device used to regulate or stop airflow in a duct system.", "mep_mechanical"),
    "Building Automation System (BAS)": ("A centralized control system for HVAC, lighting, and other building systems.", "mep_mechanical"),

    # Electrical terms
    "Service Entrance": ("The point where the utility electrical supply connects to the building electrical system.", "mep_electrical"),
    "Main Distribution Panel (MDP)": ("The primary electrical panel that receives power from the utility and distributes it to subpanels.", "mep_electrical"),
    "Switchgear": ("An assembly of switching and protective devices for controlling electrical power.", "mep_electrical"),
    "Panelboard": ("An electrical distribution panel that contains circuit breakers for branch circuits.", "mep_electrical"),
    "Circuit Breaker": ("A protective device that automatically interrupts current flow when overloaded.", "mep_electrical"),
    "Ground Fault Circuit Interrupter (GFCI)": ("A device that interrupts power when it detects current leakage to ground.", "mep_electrical"),
    "Arc Fault Circuit Interrupter (AFCI)": ("A device that detects and interrupts dangerous electrical arcs.", "mep_electrical"),
    "Uninterruptible Power Supply (UPS)": ("A device that provides backup power during utility outages.", "mep_electrical"),
    "Emergency Generator": ("A standby power source that provides electricity during utility failures.", "mep_electrical"),
    "Automatic Transfer Switch (ATS)": ("A device that automatically transfers the load from normal to emergency power.", "mep_electrical"),
    "Power Factor": ("The ratio of real power to apparent power in an electrical system.", "mep_electrical"),
    "Short Circuit Current": ("The maximum current that flows when a direct connection occurs between conductors.", "mep_electrical"),
    "Lighting Control System": ("An automated system for managing artificial lighting levels and energy use.", "mep_electrical"),
    "Footcandle": ("A unit of illuminance equal to one lumen per square foot.", "mep_electrical"),

    # Plumbing terms
    "Domestic Water System": ("The piping system that supplies potable water throughout a building.", "mep_plumbing"),
    "Sanitary Waste System": ("The drainage system that conveys wastewater from plumbing fixtures to the sewer.", "mep_plumbing"),
    "Storm Drainage System": ("The system that collects and conveys rainwater from roofs and site areas.", "mep_plumbing"),
    "Backflow Preventer": ("A device that prevents contaminated water from flowing back into the potable water supply.", "mep_plumbing"),
    "Fixture Unit": ("A standardized measure of the probable demand on a plumbing system by a single fixture.", "mep_plumbing"),
    "Water Hammer": ("A pressure surge caused by sudden changes in water flow velocity.", "mep_plumbing"),
    "Trap": ("A U-shaped pipe fitting that holds water to prevent sewer gases from entering the building.", "mep_plumbing"),
    "Vent Stack": ("A vertical pipe that provides air to the drainage system and prevents siphoning of traps.", "mep_plumbing"),
    "Water Heater": ("An appliance that heats water for domestic use.", "mep_plumbing"),
    "Recirculation System": ("A piping loop that continuously circulates hot water to reduce wait time at fixtures.", "mep_plumbing"),

    # Civil/Site terms
    "Cut and Fill": ("The process of excavating earth from one area and using it to fill another area to achieve design grades.", "civil"),
    "Grading Plan": ("A drawing showing proposed site elevations, slopes, and drainage patterns.", "civil"),
    "Stormwater Management": ("Systems and practices for controlling the quantity and quality of stormwater runoff.", "civil"),
    "Detention Basin": ("A facility that temporarily stores stormwater runoff and releases it at a controlled rate.", "civil"),
    "Retention Pond": ("A permanent pool that stores stormwater and allows pollutants to settle.", "civil"),
    "Bioswale": ("A vegetated channel designed to convey and treat stormwater runoff.", "civil"),
    "Geotechnical Investigation": ("Subsurface exploration to determine soil properties for foundation design.", "civil"),
    "Soil Bearing Capacity": ("The maximum pressure that soil can support without failure or excessive settlement.", "civil"),
    "Compaction": ("The process of mechanically densifying soil to increase its strength and reduce settlement.", "civil"),
    "Erosion Control": ("Measures to prevent soil from being displaced by water or wind during construction.", "civil"),
    "Retaining Wall": ("A structure that holds back soil to allow for grade changes.", "civil"),
    "French Drain": ("A trench filled with gravel and perforated pipe that redirects groundwater.", "civil"),

    # Construction Management terms
    "Critical Path Method (CPM)": ("A scheduling technique that identifies the longest sequence of dependent activities.", "construction_mgmt"),
    "Gantt Chart": ("A bar chart showing project tasks plotted against time.", "construction_mgmt"),
    "Request for Information (RFI)": ("A formal document requesting clarification of design intent from the architect or engineer.", "construction_mgmt"),
    "Submittal": ("Product data, shop drawings, or samples submitted by the contractor for review and approval.", "construction_mgmt"),
    "Shop Drawing": ("A detailed drawing prepared by the contractor or fabricator showing how products will be manufactured and installed.", "construction_mgmt"),
    "Change Order": ("A written document that modifies the construction contract scope, cost, or schedule.", "construction_mgmt"),
    "Punch List": ("A list of items to be completed or corrected before final acceptance of the work.", "construction_mgmt"),
    "Substantial Completion": ("The point at which work is sufficiently complete for the owner to occupy the project.", "construction_mgmt"),
    "Certificate of Occupancy": ("A document issued by the local authority permitting occupancy of a building.", "construction_mgmt"),
    "Commissioning": ("A quality-focused process for verifying that building systems perform according to design intent.", "construction_mgmt"),
    "Value Engineering": ("A systematic process to improve value by analyzing function and reducing cost.", "construction_mgmt"),
    "Lean Construction": ("An approach to construction management that minimizes waste and maximizes value.", "construction_mgmt"),
    "Integrated Project Delivery (IPD)": ("A collaborative project delivery method that aligns interests of owner, designer, and builder.", "construction_mgmt"),
    "Design-Build": ("A project delivery method where one entity provides both design and construction services.", "construction_mgmt"),
    "Construction Manager at Risk (CMAR)": ("A delivery method where the construction manager provides a guaranteed maximum price.", "construction_mgmt"),

    # BIM/Digital terms
    "Building Information Modeling (BIM)": ("A digital representation of a building's physical and functional characteristics.", "bim_digital"),
    "Level of Development (LOD)": ("A specification that defines the content and reliability of BIM elements at various stages.", "bim_digital"),
    "Clash Detection": ("The automated process of identifying physical conflicts between building systems in a 3D model.", "bim_digital"),
    "Model Coordination": ("The process of combining discipline-specific models to identify and resolve conflicts.", "bim_digital"),
    "Federated Model": ("A combined model assembled from individual discipline models without merging them.", "bim_digital"),
    "Common Data Environment (CDE)": ("A single source of information for a project, used to collect, manage, and disseminate data.", "bim_digital"),
    "Industry Foundation Classes (IFC)": ("An open, international standard for BIM data exchange between software applications.", "bim_digital"),
    "COBie": ("Construction Operations Building Information Exchange, a standard for facility management data.", "bim_digital"),
    "Digital Twin": ("A dynamic digital replica of a physical building that reflects its real-time condition.", "bim_digital"),
    "Point Cloud": ("A set of data points in 3D space, typically produced by laser scanning.", "bim_digital"),
    "Laser Scanning": ("A surveying technique that captures precise 3D measurements of existing conditions.", "bim_digital"),
    "4D BIM": ("BIM that integrates 3D geometry with construction schedule data for visualization.", "bim_digital"),
    "5D BIM": ("BIM that integrates 3D geometry with cost data for automated quantity takeoff and estimation.", "bim_digital"),
    "6D BIM": ("BIM that integrates facility management data for lifecycle management.", "bim_digital"),
    "Generative Design": ("An algorithmic approach that uses parameters and constraints to generate design alternatives.", "bim_digital"),
    "Parametric Design": ("A design process that uses parameters and rules to define geometry and relationships.", "bim_digital"),
    "BIM Execution Plan (BEP)": ("A document that defines how BIM will be implemented on a specific project.", "bim_digital"),
    "Model Element Author (MEA)": ("The party responsible for developing a specific BIM element to the required LOD.", "bim_digital"),
}


def collect_glossary_terms() -> list[dict]:
    """Collect curated AEC glossary terms."""
    terms = []
    for term_text, (definition, discipline) in AEC_GLOSSARY.items():
        term_id = term_text.lower().replace(" ", "_").replace("(", "").replace(")", "").replace("/", "_")
        terms.append({
            "id": f"glossary_{term_id}",
            "text": term_text,
            "description": definition,
            "source": "glossary",
            "discipline": discipline,
            "category": "term",
        })

    print(f"  Glossary: collected {len(terms)} terms")
    return terms


# ---------------------------------------------------------------------------
# Main collection pipeline
# ---------------------------------------------------------------------------

def collect_all() -> list[dict]:
    """Run all collection pipelines and save to terms.jsonl."""
    ensure_dirs()

    print("Collecting AEC training data...")
    all_terms = []

    # Curated sources first so their definitions win deduplication
    all_terms.extend(collect_glossary_terms())
    all_terms.extend(collect_classification_terms())
    all_terms.extend(collect_ifc_pset_terms())
    all_terms.extend(collect_ifc_bsdd_terms())
    all_terms.extend(collect_uniclass_terms())

    # Deduplicate by text (case-insensitive)
    seen = set()
    unique_terms = []
    for term in all_terms:
        key = term["text"].lower().strip()
        if key not in seen:
            seen.add(key)
            unique_terms.append(term)

    # Save
    output_path = PROCESSED_DIR / "terms.jsonl"
    with open(output_path, "w") as f:
        for term in unique_terms:
            f.write(json.dumps(term) + "\n")

    # Stats
    print(f"\nTotal unique terms: {len(unique_terms)}")
    from collections import Counter
    source_counts = Counter(t["source"] for t in unique_terms)
    discipline_counts = Counter(t["discipline"] for t in unique_terms)
    print("\nBy source:")
    for source, count in source_counts.most_common():
        print(f"  {source}: {count}")
    print("\nBy discipline:")
    for disc, count in discipline_counts.most_common():
        print(f"  {disc}: {count}")

    print(f"\nSaved to {output_path}")
    return unique_terms


if __name__ == "__main__":
    collect_all()
