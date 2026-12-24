"""Self-contained parser checks; no CAD installation, network or third-party files."""
from io import BytesIO
import json
import unittest
from zipfile import ZipFile

from schematic import read


def dump(value):
    return json.dumps(value, separators=(",", ":"))


def archive(files):
    buf = BytesIO()
    with ZipFile(buf, "w") as z:
        for key, value in files.items():
            z.writestr(key, value)
    return buf


def modern_record(kind, uid, **attrs):
    return dump({"type": kind, "id": uid}) + "||" + dump(attrs) + "|"


class SchematicJoinTests(unittest.TestCase):
    def test_board_selection_and_inherited_fields(self):
        r = modern_record
        rows = [
            r("DOCHEAD", "0", docType="DEVICE", uuid="dev"),
            r("META", "0", attributes={"Value": "10k", "Footprint": "fp"}),
            r("DOCHEAD", "0", docType="FOOTPRINT", uuid="fp"),
            r("META", "0", title="R0603"),
        ]
        for board in ("unrelated", "target"):
            rows.extend([
                r("DOCHEAD", "0", docType="SCH", uuid="sch-" + board),
                r("META", "0", board=board),
                r("DOCHEAD", "0", docType="SCH_PAGE", uuid="page-" + board),
                r("COMPONENT", "c", x=2, y=9),
                r("ATTR", "a", parentId="c", key="Designator", value="R1"),
                r("ATTR", "b", parentId="c", key="Device", value="dev"),
                r("ATTR", "d", parentId="c", key="Value", value=None),
                r("ATTR", "e", parentId="wire", key="NET", value=board),
                r("META", "0", title="P1", schematic="sch-" + board),
            ])
        rows.extend([
            r("DOCHEAD", "0", docType="PCB", uuid="pcb"),
            r("META", "0", board="target"),
            r("COMPONENT", "p", x=10, y=20),
            r("ATTR", "a", parentId="p", key="Designator", value="R1"),
            r("PAD_NET", dump(["PAD_NET", "p", "1"]), padNet="target"),
        ])
        graph = read(archive({"board.epru": "\n".join(rows)}))
        self.assertEqual(graph["parts"]["R1"], {
            "value": "10k", "pkg": "R0603", "pins": {"1": "target"},
            "source": {"id": "c", "page": "P1", "x": 2, "y": 9},
        })
        self.assertEqual(graph["labels"], {"P1": ["target"]})

    def test_legacy_override_and_exclusion_of_multipart_symbols(self):
        meta = {
            "devices": {"dev": {"attributes": {"Value": "10k"}}},
            "footprints": {},
            "boards": {"A": {"pcb": "board", "schematic": "sch"}},
            "schematics": {"sch": {"sheets": [{"name": "P1", "id": 1}]}},
        }
        pcb = []
        for ref in ("R1", "U1"):
            pcb.extend([
                ["COMPONENT", ref, "", "", 10, 20],
                ["ATTR", "", "", ref, "", "", "", "Designator", ref],
                ["PAD_NET", ref, "1", "3V3"],
            ])
        sch = [
            ["COMPONENT", "r", "", 2, 3],
            ["ATTR", "a", "r", "Designator", "R1"],
            ["ATTR", "b", "r", "Device", "dev"],
            ["ATTR", "c", "r", "Value", "100k"],
            ["COMPONENT", "x", "", 0, 0],
            ["COMPONENT", "y", "", 1, 1],
            ["ATTR", "d", "x", "Designator", "U1"],
            ["ATTR", "e", "y", "Designator", "U1"],
        ]
        graph = read(archive({
            "project.json": dump(meta),
            "PCB/board.epcb": "\n".join(map(dump, pcb)),
            "SHEET/sch/1.esch": "\n".join(map(dump, sch)),
        }))
        self.assertEqual(graph["parts"]["R1"]["value"], "100k")
        self.assertEqual(graph["omitted"], ["U1"])
        self.assertNotIn("U1", graph["parts"])


if __name__ == "__main__":
    unittest.main()
