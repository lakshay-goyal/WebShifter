#!/usr/bin/env python3
"""Read the cell values of an .xlsx file back as JSON. Standard library only.

Usage: python read_workbook.py <file.xlsx>
Prints { "sheets": [ { "name", "hidden", "rows": [[cell values…]] } ] } in workbook order. Shared and inline strings
are resolved; an empty cell is null; trailing empty cells and rows are dropped. Formats and formulas are not read.
"""
import json
import posixpath
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
PKG = "{http://schemas.openxmlformats.org/package/2006/relationships}"


def text_of(node):
    """Text of a string item: plain <t>, or the concatenation of rich-text runs (phonetic runs are skipped)."""
    if node is None:
        return ""
    parts = []
    for child in node:
        if child.tag == MAIN + "t":
            parts.append(child.text or "")
        elif child.tag == MAIN + "r":
            parts.extend(t.text or "" for t in child.findall(MAIN + "t"))
    return "".join(parts)


def column_index(ref):
    index = 0
    for ch in re.match(r"[A-Z]+", ref).group(0):
        index = index * 26 + (ord(ch) - 64)
    return index - 1


def cell_value(cell, shared):
    kind = cell.get("t", "n")
    if kind == "inlineStr":
        return text_of(cell.find(MAIN + "is"))
    raw = cell.find(MAIN + "v")
    if raw is None or raw.text is None:
        return None
    if kind == "s":
        return shared[int(raw.text)]
    if kind == "b":
        return raw.text == "1"
    if kind in ("str", "e"):
        return raw.text
    number = float(raw.text)
    return int(number) if number.is_integer() else number


def read_rows(root, shared):
    rows = []
    for row in root.iter(MAIN + "row"):
        number = int(row.get("r", len(rows) + 1))
        while len(rows) < number:
            rows.append([])
        values = rows[number - 1]
        for position, cell in enumerate(row.findall(MAIN + "c")):
            index = column_index(cell.get("r")) if cell.get("r") else position
            while len(values) <= index:
                values.append(None)
            values[index] = cell_value(cell, shared)
        while values and values[-1] is None:
            values.pop()
    while rows and not rows[-1]:
        rows.pop()
    return rows


def read_workbook(path):
    with zipfile.ZipFile(path) as archive:
        names = set(archive.namelist())
        shared = []
        if "xl/sharedStrings.xml" in names:
            shared = [text_of(si) for si in ET.fromstring(archive.read("xl/sharedStrings.xml")).findall(MAIN + "si")]
        targets = {}
        for rel in ET.fromstring(archive.read("xl/_rels/workbook.xml.rels")).findall(PKG + "Relationship"):
            target = rel.get("Target")
            targets[rel.get("Id")] = target.lstrip("/") if target.startswith("/") else posixpath.normpath(posixpath.join("xl", target))
        sheets = []
        for sheet in ET.fromstring(archive.read("xl/workbook.xml")).iter(MAIN + "sheet"):
            part = targets.get(sheet.get(REL + "id"))
            rows = read_rows(ET.fromstring(archive.read(part)), shared) if part in names else []
            sheets.append({"name": sheet.get("name"), "hidden": sheet.get("state", "visible") != "visible", "rows": rows})
        return {"sheets": sheets}


def main(argv):
    if len(argv) != 2:
        sys.stderr.write("usage: read_workbook.py <file.xlsx>\n")
        return 3
    try:
        result = read_workbook(argv[1])
    except (OSError, KeyError, zipfile.BadZipFile, ET.ParseError) as error:
        sys.stderr.write("cannot read %s: %s\n" % (argv[1], error))
        return 1
    json.dump(result, sys.stdout, ensure_ascii=False)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
