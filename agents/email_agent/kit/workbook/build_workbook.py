#!/usr/bin/env python3
"""Write the review workbook from reports/workbook-model.json (PRD §19.3, §19.6).

Usage: python build_workbook.py <workbook-model.json> <out.xlsx> [<model sha256>]

Layout and formatting only: every value, column, order, dropdown list and status colour is decided in the model
(kit/lib/workbook-model.mjs). Standard library plus XlsxWriter. No formulas, no clock: document properties are fixed
and XlsxWriter writes fixed zip timestamps, so the same model gives the same bytes.
"""
import datetime
import hashlib
import json
import sys

try:
    import xlsxwriter
except ImportError:  # the caller turns exit code 2 into an environment error with the install command
    sys.stderr.write("xlsxwriter is not installed\n")
    sys.exit(2)

FONT = {"font_name": "Arial", "font_size": 10}
HEADER = {**FONT, "bold": True, "font_color": "#FFFFFF", "bg_color": "#333F4F", "text_wrap": True, "valign": "top", "border": 1, "border_color": "#333F4F"}
CELL = {**FONT, "text_wrap": True, "valign": "top"}
TONES = {
    "green": {"bg_color": "#C6EFCE", "font_color": "#006100"},
    "amber": {"bg_color": "#FFEB9C", "font_color": "#7F4F00"},
    "red": {"bg_color": "#FFC7CE", "font_color": "#9C0006"},
    "blue": {"bg_color": "#DDEBF7", "font_color": "#1F4E78"},
}
CREATED = datetime.datetime(2026, 1, 1, 0, 0, 0)
META_HASH_KEY = "model_sha256"


class Formats:
    """Cell formats, created once per distinct combination."""

    def __init__(self, workbook):
        self.workbook = workbook
        self.cache = {}

    def get(self, **props):
        key = tuple(sorted(props.items()))
        if key not in self.cache:
            self.cache[key] = self.workbook.add_format(dict(props))
        return self.cache[key]

    def cell(self, column, swatch=None):
        props = dict(CELL)
        props["locked"] = not column.get("editable", False)
        if column["kind"] == "link":
            props.update({"font_color": "#0563C1", "underline": 1})
        if column["kind"] == "number":
            props["align"] = "right"
        if swatch:
            props.update({"bg_color": swatch, "border": 1, "border_color": "#BFBFBF"})
        return self.get(**props)


def write_cell(sheet, row, col, value, fmt):
    """One model cell: a link object, a number, a string, or blank. Strings are never read as formulas."""
    if isinstance(value, dict):
        if "sheet" in value:
            url = "internal:'%s'!%s" % (value["sheet"].replace("'", "''"), value["cell"])
        else:
            # XlsxWriter accepts a relative file link only with the "external:" prefix (it stores Windows separators).
            url = "external:" + value["path"]
        sheet.write_url(row, col, url, fmt, value["text"])
    elif isinstance(value, bool):
        sheet.write_string(row, col, "Yes" if value else "No", fmt)
    elif isinstance(value, (int, float)):
        sheet.write_number(row, col, value, fmt)
    elif value is None or value == "":
        sheet.write_blank(row, col, None, fmt)
    else:
        sheet.write_string(row, col, str(value), fmt)


def status_rules(column, styles):
    """Status styles that can apply to a column: all of them, or those among its dropdown values."""
    allowed = column.get("validation")
    return [s for s in styles if allowed is None or s["value"] in allowed]


def add_conditional_formats(sheet, col, last_row, column, styles, formats):
    for style in status_rules(column, styles):
        fmt = formats.get(**TONES[style["tone"]])
        if style["match"] == "begins_with":
            rule = {"type": "text", "criteria": "begins with", "value": style["value"], "format": fmt}
        else:
            rule = {"type": "cell", "criteria": "==", "value": '"%s"' % style["value"].replace('"', '""'), "format": fmt}
        sheet.conditional_format(1, col, last_row, col, rule)


def add_dropdowns(sheet, col, column, rows):
    """Dropdown lists: one per run of rows that share the same allowed values."""
    default = column.get("validation")
    by = column.get("validation_by")
    lists = []
    for row in rows:
        values = default
        if by:
            values = by["values"].get(str(row.get(by["key"], "")), default)
        lists.append(values)
    if not lists:
        lists = [default]
    start = 0
    for i in range(1, len(lists) + 1):
        if i < len(lists) and lists[i] == lists[start]:
            continue
        if lists[start]:
            sheet.data_validation(start + 1, col, i, col, {
                "validate": "list", "source": lists[start], "ignore_blank": True,
                "error_title": "Choose a listed value", "error_message": "Allowed: " + ", ".join(lists[start]),
            })
        start = i


def write_sheet(workbook, spec, styles, formats, model_hash):
    sheet = workbook.add_worksheet(spec["name"])
    columns = spec["columns"]
    rows = spec["rows"]
    last_row = max(len(rows), 1)  # a table needs one data row, so an empty sheet keeps one blank row
    last_col = len(columns) - 1
    header = formats.get(**HEADER)

    for c, column in enumerate(columns):
        sheet.set_column(c, c, column["width"])
        fmt = formats.cell(column)
        for r in range(last_row):
            row = rows[r] if r < len(rows) else {}
            value = row.get(column["key"], "")
            if spec["name"] == "_meta" and row.get("key") == META_HASH_KEY and column["key"] == "value":
                value = model_hash
            if column["kind"] == "swatch":
                colour = value if isinstance(value, str) and value.startswith("#") else None
                sheet.write_blank(r + 1, c, None, formats.cell(column, colour))
            elif isinstance(value, dict):
                write_cell(sheet, r + 1, c, value, formats.cell({**column, "kind": "link"}))
            elif column["kind"] == "link":
                write_cell(sheet, r + 1, c, value, formats.cell({**column, "kind": "text"}))
            else:
                write_cell(sheet, r + 1, c, value, fmt)
        if column["kind"] in ("status", "review"):
            add_conditional_formats(sheet, c, last_row, column, styles, formats)
        if column.get("validation"):
            add_dropdowns(sheet, c, column, rows)

    sheet.add_table(0, 0, last_row, last_col, {
        "name": spec["table"], "style": "Table Style Light 1", "banded_rows": False, "autofilter": True,
        "columns": [{"header": column["header"], "header_format": header} for column in columns],
    })
    sheet.freeze_panes(1, 1 if spec.get("freeze_first_column") else 0)
    sheet.set_landscape()
    sheet.set_paper(9)
    sheet.fit_to_pages(1, 0)
    sheet.repeat_rows(0)
    sheet.set_margins(left=0.4, right=0.4, top=0.5, bottom=0.5)
    sheet.protect("", {
        "select_locked_cells": True, "select_unlocked_cells": True, "format_columns": True, "format_rows": True,
        "autofilter": True, "sort": True,
    })
    if spec.get("hidden"):
        sheet.hide()
    return sheet


def main(argv):
    if len(argv) not in (3, 4):
        sys.stderr.write("usage: build_workbook.py <workbook-model.json> <out.xlsx> [<model sha256>]\n")
        return 3
    with open(argv[1], "rb") as handle:
        raw = handle.read()
    model = json.loads(raw.decode("utf-8"))
    model_hash = argv[3] if len(argv) == 4 else hashlib.sha256(raw).hexdigest()
    meta = model["meta"]

    workbook = xlsxwriter.Workbook(argv[2], {
        "in_memory": True, "strings_to_numbers": False, "strings_to_formulas": False, "strings_to_urls": False,
    })
    workbook.set_properties({
        "title": "%s — email automation review" % meta["store_name"],
        "subject": "Package revision %s" % meta["package_revision"],
        "author": "email-kit", "company": "", "category": "Review workbook",
        "comments": "Generated from workbook-model.json. Derived cells are locked; review columns are editable.",
        "created": CREATED,
    })
    formats = Formats(workbook)
    first = None
    for spec in model["sheets"]:
        sheet = write_sheet(workbook, spec, model.get("status_styles", []), formats, model_hash)
        if first is None and not spec.get("hidden"):
            first = sheet
    if first is not None:
        first.activate()
        first.set_first_sheet()
    workbook.close()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
