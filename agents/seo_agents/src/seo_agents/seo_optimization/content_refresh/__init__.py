"""Content management (C6 owner extension): what each indexable page must answer, and when to refresh it.

Files, in reading order:
    page_intent.py     classify_intent() (deterministic, page type + query signals), intent_block(): the page plan's
                       `intent` block (primary intent + evidence, target queries, questions, gaps, answer-first outline)
    refresh_record.py  content_hash(), build_refresh_record(), write_content_refresh(): <output_root>/content/<page_id>.json
                       with status fresh | changed | stale across runs
"""
