"""Join schematic attributes and source locations with explicit PCB pad nets.

Limited to the pinned .epro/.epro2 corpus. Never infer connections from symbol
coordinates, or conflate pages from other boards in the same project.
"""
from collections import defaultdict
import json
from pathlib import Path
import sys
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import import_board


def read_lines(z, item):
    if item.file_size > 128 * 1024**2:
        raise ValueError("Oversized document")
    with z.open(item) as f:
        for raw in f:
            yield raw.decode("utf-8-sig").strip()


class Page:
    def __init__(self):
        self.meta = {}
        self.points = {}
        self.attributes = defaultdict(dict)
        self.labels = set()

    def attr(self, uid, key, value):
        if key in ("NET", "Global Net Name") and value:
            self.labels.add(value)
        if key in ("Designator", "Value", "Footprint", "Device"):
            self.attributes[uid][key] = value


def legacy(z, pcb):
    meta = json.loads(z.read("project.json"))
    (sch,) = [b["schematic"] for b in meta["boards"].values()
              if b["pcb"] == Path(pcb.filename).stem]
    pages = []
    for sheet in meta["schematics"][sch]["sheets"]:
        page = Page()
        item = z.getinfo(f"SHEET/{sch}/{sheet['id']}.esch")
        for line in read_lines(z, item):
            if line.startswith('["COMPONENT",'):
                a = json.loads(line)
                page.points[a[1]] = (a[3], a[4])
            elif line.startswith('["ATTR",'):
                a = json.loads(line)
                page.attr(a[2], a[3], a[4])
        pages.append((sheet["name"], page))
    return pages, meta["devices"], meta["footprints"]


def modern(z, item):
    pages, schematics, devices, footprints = {}, {}, {}, {}
    doc, first_pcb, board = None, None, None
    for line in read_lines(z, item):
        if "||" not in line:
            continue
        header, body = line.split("||", 1)
        h, body = json.loads(header), body.rstrip("|")
        kind = h["type"]
        if kind == "DOCHEAD":
            head = json.loads(body)
            doc, uid = head["docType"], head["uuid"]
            if doc == "PCB" and first_pcb is None:
                first_pcb = uid
            if doc == "SCH_PAGE":
                pages[uid] = Page()
        elif kind == "META":
            if doc == "PCB" and uid == first_pcb:
                board = json.loads(body)["board"]
            elif doc == "SCH":
                schematics[uid] = json.loads(body)["board"]
            elif doc == "SCH_PAGE":
                pages[uid].meta = json.loads(body)
            elif doc == "DEVICE":
                devices[uid] = json.loads(body)
            elif doc == "FOOTPRINT":
                footprints[uid] = json.loads(body)
        elif doc == "SCH_PAGE" and kind == "COMPONENT":
            v = json.loads(body)
            pages[uid].points[h["id"]] = (v["x"], v["y"])
        elif doc == "SCH_PAGE" and kind == "ATTR":
            v = json.loads(body)
            pages[uid].attr(v["parentId"], v["key"], v.get("value"))
    if not board:
        raise ValueError("No board linked to first PCB")
    (sch,) = [uid for uid, owner in schematics.items() if owner == board]
    return ([(p.meta["title"], p) for p in pages.values() if p.meta["schematic"] == sch],
            devices, footprints)


def read(path):
    pcb = import_board.read(path)["parts"]
    with ZipFile(path) as z:
        item = next(f for f in z.infolist() if f.filename.endswith((".epcb", ".epru")))
        parse = modern if item.filename.endswith(".epru") else legacy
        pages, devices, footprints = parse(z, item)
    labels = {name: sorted(page.labels) for name, page in pages}
    if not pages or len(labels) != len(pages):
        raise ValueError("Missing or ambiguous schematic page")
    matches = defaultdict(list)
    for name, page in pages:
        for uid, (x, y) in page.points.items():
            attrs = page.attributes[uid]
            ref = attrs.get("Designator")
            if ref not in pcb:
                continue
            default = devices.get(attrs.get("Device"), {}).get("attributes", {})
            value = attrs.get("Value") or default.get("Value") or ""
            footprint = attrs.get("Footprint") or default.get("Footprint") or ""
            pkg = footprints.get(footprint, {}).get("title") or footprint
            matches[ref].append(dict(value=str(value), pkg=str(pkg), pins=pcb[ref]["pins"],
                                     source=dict(page=name, id=uid, x=x, y=y)))
    # Exclude multipart symbols that would require per-pin source resolution.
    parts = {ref: rows[0] for ref, rows in matches.items() if len(rows) == 1}
    return dict(parts=parts, labels=labels, omitted=sorted(pcb.keys() - parts.keys()))


if __name__ == "__main__":
    print(json.dumps(read(sys.argv[1])))
