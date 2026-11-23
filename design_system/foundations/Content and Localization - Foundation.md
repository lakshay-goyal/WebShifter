# Content and localization

[Foundations](Foundations%20-%20Overview.md)

Use concrete nouns and verbs. “Save changes” is clearer than “Submit” when the result is known. Error messages explain the issue and a correction: “Enter an email address such as name@example.com.” Do not blame the person or expose internal stack traces.

## Content slots

A component contract names required and optional slots. Remove absent optional slots cleanly; do not leave blank headings or empty image frames. Keep labels independent from placeholders. Destructive actions identify the affected item and their consequence when relevant.

Storefront content must come from real product data. Do not fabricate scarcity, reviews, discounts, certifications or agency client results. All preview prices, names, plans and metrics are labelled demonstration content.

## Localization

Use the platform’s translation mechanism rather than embedding strings in reusable business code. Test expansion, plural forms, punctuation, non-Latin scripts and long unbroken identifiers. Do not concatenate translated fragments whose grammatical order may differ.

Format money with the platform formatter or locale-aware currency tools. Keep minor-unit precision correct for each currency. Date-only values are not timestamps; a timezone conversion can shift a birthday or delivery date. Display time periods and timezone context for operational metrics.

Set document language and direction. The CSS uses logical properties where practical, but that does not prove RTL acceptance: review directional icons, tab arrow behavior, image crops and navigation order in the target language. Current horizontal tabs demonstrate LTR behavior; adapt direction-aware arrows before claiming RTL support.

## Long and missing values

Allow wrapping before truncation. If truncation is essential in a dense view, preserve the full value through an accessible detail route. Use “Not available” for missing information when that distinction matters; do not replace missing numbers with zero.
