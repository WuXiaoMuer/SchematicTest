"""Read the first PCB in JLCEDA Pro .epro / .epro2 without extracting files."""
import sys
import json
from zipfile import ZipFile


def records(archive):
    with ZipFile(archive) as z:
        target = next(f for f in z.infolist() if f.filename.endswith((".epcb", ".epru")))
        if target.file_size > 128 * 1024**2:
            raise ValueError("Oversized document")
        pcb = False
        with z.open(target) as lines:
            for raw in lines:
                s = raw.decode("utf-8-sig").strip()
                if target.filename.endswith(".epcb"):
                    if not s.startswith(('["ATTR",', '["COMPONENT",', '["PAD_NET",')):
                        continue
                    a = json.loads(s)
                    if a[0] == "ATTR":
                        yield "attribute", a[3], a[7], a[8]
                    elif a[0] == "PAD_NET":
                        yield "pin", a[1], a[2], a[3]
                    else:
                        yield "position", a[1], a[4], a[5]
                    continue
                if "||" not in s:
                    continue
                header, data = s.split("||", 1)
                h = json.loads(header)
                kind = h["type"]
                if kind == "DOCHEAD":
                    if pcb:
                        return
                    pcb = json.loads(data.rstrip("|"))["docType"] == "PCB"
                if not pcb or kind not in {"ATTR", "COMPONENT", "PAD_NET"}:
                    continue
                v = json.loads(data.rstrip("|") or "{}")
                if kind == "ATTR":
                    yield "attribute", v["parentId"], v["key"], v.get("value")
                elif kind == "PAD_NET":
                    _, parent, pin, *_ = json.loads(h["id"])
                    yield "pin", parent, pin, v.get("padNet")
                else:
                    yield "position", h["id"], v["x"], v["y"]


def read(archive):
    raw = {}
    for kind, uid, key, value in records(archive):
        c = raw.setdefault(uid, {"pins": {}, "attributes": {}})
        if kind == "pin":
            number = str(key)
            if number in c["pins"] and c["pins"][number] != (value or ""):
                raise ValueError("Conflicting pad nets " + uid)
            c["pins"][number] = value or ""
        elif kind == "attribute":
            c["attributes"][key] = value
        else:
            c["source"] = dict(id=uid, page="PCB", x=key, y=value)
    parts = {}
    for c in raw.values():
        a = c["attributes"]
        ref = a.get("Designator")
        if not ref or "source" not in c:
            continue
        if ref in parts:
            raise ValueError("Duplicate reference " + ref)
        parts[ref] = dict(pins=c["pins"], source=c["source"],
                          value=a.get("Value") or a.get("Name") or "",
                          pkg=a.get("FootprintName") or a.get("Footprint") or "")
    if not parts or not any(c["pins"] for c in parts.values()):
        raise ValueError("No accessible PCB pad nets")
    return {"parts": parts}


if __name__ == "__main__":
    print(json.dumps(read(sys.argv[1])))
