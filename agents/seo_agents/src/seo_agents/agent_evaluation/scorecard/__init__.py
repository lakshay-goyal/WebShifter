"""The run scorecard (spec E4): one `<out>/runs/<run_id>/scorecard.json` per run and a flat `<out>/trend.csv`.

    scorecard_builder.py     ScorecardBuilder.build(run_dir) / write(run_dir); write_scorecard(seo_dir, ...) for
                             the pipeline: scorecard.json plus its trend.csv row
    trend_writer.py          append_trend_row(seo_dir, card): one row per run, header written once
    scorecard.schema.json    the JSON Schema of scorecard.json (copied to the harness as
                             schemas/seo-scorecard.schema.json; read by `cli.py validate-seo`)
"""
