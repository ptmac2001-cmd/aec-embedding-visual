"""
buildingSMART Data Dictionary (bSDD) API client.

Fetches classification dictionaries (IFC 4.3, Uniclass 2015, etc.) from the
free public bSDD API with local caching so re-runs are instant.

API docs: https://api.bsdd.buildingsmart.org/swagger
"""

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Dict, List, Optional

BSDD_API = "https://api.bsdd.buildingsmart.org/api"

IFC_43_URI = "https://identifier.buildingsmart.org/uri/buildingsmart/ifc/4.3"
UNICLASS_URI = "https://identifier.buildingsmart.org/uri/nbs/uniclass2015/1"

USER_AGENT = "AEC-Embedding-Model/1.0"


def _get_json(url: str, retries: int = 5) -> dict:
    """GET with exponential backoff on rate limits and transient errors."""
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=60) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503) and attempt < retries - 1:
                wait = 2 ** (attempt + 2)  # 4s, 8s, 16s, 32s
                print(f"    HTTP {e.code}, retrying in {wait}s...")
                time.sleep(wait)
            else:
                raise
    raise RuntimeError("unreachable")


def fetch_dictionary_classes(dict_uri: str, cache_path: Optional[Path] = None) -> List[dict]:
    """Fetch all classes in a bSDD dictionary (paginated), with optional caching."""
    if cache_path and cache_path.exists():
        return json.loads(cache_path.read_text())

    classes: List[dict] = []
    offset = 0
    while True:
        params = urllib.parse.urlencode({
            "Uri": dict_uri,
            "UseNestedClasses": "false",
            "Offset": offset,
            "Limit": 1000,
        })
        data = _get_json(f"{BSDD_API}/Dictionary/v1/Classes?{params}")
        batch = data.get("classes", [])
        classes.extend(batch)
        total = data.get("classesTotalCount", 0)
        offset += len(batch)
        print(f"    fetched {offset}/{total} classes")
        if not batch or offset >= total:
            break
        time.sleep(1)  # stay under the API rate limit

    if cache_path:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(json.dumps(classes))
    return classes


def fetch_class_definitions(
    class_uris: List[str],
    cache_path: Optional[Path] = None,
    workers: int = 6,
) -> Dict[str, str]:
    """Fetch full (untruncated) definitions for individual classes.

    Returns {uri: definition}. Caches incrementally so an interrupted run
    resumes where it left off.
    """
    cached: Dict[str, str] = {}
    if cache_path and cache_path.exists():
        cached = json.loads(cache_path.read_text())

    missing = [u for u in class_uris if u not in cached]
    if not missing:
        return cached

    def fetch_one(uri: str):
        params = urllib.parse.urlencode({
            "Uri": uri,
            "IncludeClassProperties": "false",
            "IncludeChildClassReferences": "false",
            "IncludeClassRelations": "false",
        })
        try:
            data = _get_json(f"{BSDD_API}/Class/v1?{params}")
            return uri, data.get("definition") or ""
        except Exception:
            return uri, ""

    def save():
        if cache_path:
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            cache_path.write_text(json.dumps(cached))

    print(f"    fetching {len(missing)} full class definitions...")
    with ThreadPoolExecutor(max_workers=workers) as executor:
        for i, (uri, definition) in enumerate(executor.map(fetch_one, missing)):
            cached[uri] = definition
            if (i + 1) % 200 == 0:
                print(f"    definitions {i + 1}/{len(missing)}")
                save()
    save()
    return cached
