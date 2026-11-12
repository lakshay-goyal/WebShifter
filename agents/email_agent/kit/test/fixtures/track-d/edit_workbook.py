"""Test helper: rewrite cells of an .xlsx as a reviewer would, using the standard library only.

Usage: python edit_workbook.py <in.xlsx> <out.xlsx> '<json list of {"sheet", "row_id", "column_header", "value"}>'

The row is the first row (after the header) whose first-column value equals row_id; the column is found by its header
text in row 1. Each cell is rewritten as an inline string, keeping its style. Not used by the toolkit itself.
"""
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
M = "{%s}" % MAIN_NS


def text_of(node):
    if node is None:
        return ""
    return "".join(t.text or "" for t in node.iter(M + "t"))


def col_letters(ref):
    return re.match(r"[A-Z]+", ref).group(0)


def col_number(letters):
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n


def cell_text(cell, shared):
    kind = cell.get("t", "n")
    if kind == "inlineStr":
        return text_of(cell.find(M + "is"))
    v = cell.find(M + "v")
    if v is None or v.text is None:
        return ""
    if kind == "s":
        return shared[int(v.text)]
    return v.text


def sheet_paths(archive):
    wb = ET.fromstring(archive.read("xl/workbook.xml"))
    rels = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
    targets = {r.get("Id"): r.get("Target") for r in rels.findall("{%s}Relationship" % PKG_REL_NS)}
    out = {}
    for sheet in wb.find(M + "sheets"):
        target = targets[sheet.get("{%s}id" % REL_NS)].lstrip("/")
        out[sheet.get("name")] = target if target.startswith("xl/") else "xl/" + target
    return out


def register_namespaces(data):
    import io
    for _, (prefix, uri) in ET.iterparse(io.BytesIO(data), events=("start-ns",)):
        ET.register_namespace(prefix, uri)


def set_cell(row, ref, value):
    cell = next((c for c in row.findall(M + "c") if c.get("r") == ref), None)
    if cell is None:
        cell = ET.Element(M + "c", {"r": ref})
        cells = row.findall(M + "c")
        pos = len(cells)
        for i, c in enumerate(cells):
            if col_number(col_letters(c.get("r"))) > col_number(col_letters(ref)):
                pos = i
                break
        row.insert(list(row).index(cells[pos]) if pos < len(cells) else len(list(row)), cell)
    style = cell.get("s")
    for child in list(cell):
        cell.remove(child)
    cell.attrib.clear()
    cell.set("r", ref)
    if style is not None:
        cell.set("s", style)
    cell.set("t", "inlineStr")
    is_node = ET.SubElement(cell, M + "is")
    t = ET.SubElement(is_node, M + "t")
    t.text = value
    t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")


def main(argv):
    if len(argv) != 4:
        print(__doc__, file=sys.stderr)
        return 3
    src, dst, edits = argv[1], argv[2], json.loads(argv[3])
    with zipfile.ZipFile(src) as archive:
        entries = {i.filename: archive.read(i.filename) for i in archive.infolist()}
        order = [i.filename for i in archive.infolist()]
        paths = sheet_paths(archive)
    shared = []
    if "xl/sharedStrings.xml" in entries:
        shared = [text_of(si) for si in ET.fromstring(entries["xl/sharedStrings.xml"]).findall(M + "si")]
    trees = {}
    for edit in edits:
        part = paths[edit["sheet"]]
        if part not in trees:
            register_namespaces(entries[part])
            trees[part] = ET.fromstring(entries[part])
        rows = trees[part].find(M + "sheetData").findall(M + "row")
        header = {cell_text(c, shared): col_letters(c.get("r")) for c in rows[0].findall(M + "c")}
        letters = header[edit["column_header"]]
        target = None
        for row in rows[1:]:
            first = next((c for c in row.findall(M + "c") if col_letters(c.get("r")) == "A"), None)
            if first is not None and cell_text(first, shared) == edit["row_id"]:
                target = row
                break
        if target is None:
            raise SystemExit("row %r not found on sheet %r" % (edit["row_id"], edit["sheet"]))
        set_cell(target, letters + target.get("r"), str(edit["value"]))
    for part, root in trees.items():
        entries[part] = ET.tostring(root, xml_declaration=True, encoding="UTF-8")
    with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as out:
        for name in order:
            out.writestr(name, entries[name])
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
