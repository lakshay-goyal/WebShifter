# Content lint checks

Read when `node kit/cli.mjs content lint --store <store_id> [--email <email_id>]`
reports a finding. `content lint` and `validate content` are the same rule set
(`kit/lib/rules/content.mjs`); `content lint` can be limited to one or more emails
(`--email a,b`). Schema validation runs first (`SCHEMA`); a file that fails the schema
gets schema findings only.

Exit code 0 means no critical finding. Warnings are listed and do not block recording.

Rules the PRD numbers keep the PRD's ID; the `CNT-` IDs are this toolkit's.

## Variables and placeholders

| ID | Checks | Severity | Honest fix |
|---|---|---|---|
| P-01 | Every placeholder, block `source`, `conditional` variable and footer variable is declared in the workflow's `variables` | critical | Use a declared variable. If the email needs a new value, report it; the workflow generator declares variables. |
| P-02 | Only the neutral placeholder constructs and filters are used; `{% if %}` and `{% for %}` are closed inside the same string and nested at most two levels; loops and block sources point at array variables; a `conditional.if` is a variable or one comparison | critical | Rewrite in the allowed form (`placeholder-syntax.md`) |
| P-03 | A variable appears only where its `context` allows (subject → `subject`; preview → `subject` or `html_text`; body text → `html_text`; `alt` → `html_attr` or `html_text`; `href` and `src` → `url`); a variable used as a whole URL carries the `url` filter | critical | Move the variable, or leave it out |
| P-05 | Every optional variable has a `default` filter or sits inside a conditional on that variable | critical | Add `\| default: "…"`, or wrap the text |
| P-09 | The plan targets the agency plugin runtime (`runtime_profile`): only `{{ v }}`, `\| url`, `\| money`, `\| date: "short"\|"long"`, a final `\| default: "…"` and `{% for item in cart\|checkout\|order.line_items limit: N %}` (N 1–12, no nesting); no `{% if %}`, no `conditional` block, no `upcase` or `truncate` | critical | Rewrite with `\| default`; drop the conditional |
| SEC-9 | No `sensitive` variable in the subject or preview text | critical | Remove it |
| CNT-02 | `variables_used` equals the variables the file actually uses — placeholders in any string, `source` of `line_items` and `product_row`, each `conditional` variable, and the footer elements' variables — and lists only declared variables | critical | Set the list to what the finding prints |
| CNT-12 | Every language version of an email uses the same variables | warning | Write each language from the same structure |

## Facts and claims

| ID | Checks | Severity | Honest fix |
|---|---|---|---|
| CNT-03 | Every claim cites a fact that exists in the profile with status `user_provided` or `verified` | critical | Cite the right fact; if there is none, remove the sentence or write a neutral alternative, and report the email as an open confirmation |
| CNT-04 | Pattern scan: outside cited blocks, no price or currency amount, percentage, duration or delivery time, offer, guarantee, warranty, discount or stock statement, review or customer count, deadline or expiry | critical | Move the statement into a block that cites the supporting fact — or delete it. Adding a claim that does not support the sentence is fabrication, not a fix. |
| CNT-05 | Pattern scan: outside cited blocks, no other number and no superlative ("best", "fastest", "#1", "award-winning") | warning | Cite, rephrase, or leave it and say why in your report |
| CNT-11 | Every number in a cited block appears in the fact it cites (value, URL or quoted evidence) | warning | Use the figure exactly as the fact states it |

How the scan treats text: placeholders and URLs are removed first, so variables and
links are never flagged. Blocks with `claims` are exempt from CNT-04 and CNT-05. The
subject, the preview and the plain text have no claims of their own: a figure there is
accepted when a cited block of the same file states the same figure in the same words
("30 days"). `href`, `src` and `code` values are not scanned.

## Time

| ID | Checks | Severity | Honest fix |
|---|---|---|---|
| CNT-06 | No elapsed-time expression ("an hour ago", "yesterday", "it's been a while", "three days since") while `timing_sensitive` is `false` | critical | Rephrase so that the text is true at any delay; set `timing_sensitive: true` only if the email cannot work otherwise |

## Legal class, subject and footer

| ID | Checks | Severity | Honest fix |
|---|---|---|---|
| SEC-6 | The subject of a transactional email contains no promotional wording | critical | Name the transaction and nothing else |
| CNT-07 | A transactional email contains no promotional wording in preview, body or plain text and no `product_row` block | critical | Remove it; a promotional transactional email must first be reclassified by the planner |
| CNT-08 | Subject at most about 50 characters, preview 40 to 90, measured with the variables' example values | warning | Adjust the length |
| CNT-09 | The subject does not start with a reply or forward prefix ("Re:", "Fwd:") | critical | Remove the prefix |
| SEC-5 | `footer.elements` contains everything the legal class, the markets, the plan and the workflow require | critical | Add the elements (`footer-requirements.md`) |
| | The footer shows a postal address, but the profile's `sender.postal_address` is not `user_provided` or `verified` | warning | Report it; the operator must supply the address before release |
| X-02 | The plain text contains every `button` and `text_link` URL, and the unsubscribe and sender identity lines where those elements are required | critical | Write the URL or line out, with the same placeholder |
| | The plain text lacks a line for another footer element | warning | Add the line |
| X-03 | The plain text contains no markup | warning | Write it as text |

## Structure

| ID | Checks | Severity | Honest fix |
|---|---|---|---|
| CNT-01 | The file name is `<email_id>.<lang>.content.json`; the email is in the plan; the language is planned for it; its workflow file exists | critical | Write only planned emails and languages; run the workflows stage first |
| CNT-10 | Block types and counts fit the tier (PRD §12.4). T1: no `hero`, `image` or `product_row`; one primary `button`; no secondary button or `text_link`. T2: one primary, one secondary; at most 3 images; at most one `product_row`, with `limit` 2 or less. T3: one primary, up to three secondary; at most 8 images. T4: no `hero`, `image`, `product_row` or `button`; at most one `text_link`; `line_items` only with `columns` that exclude `image`. | critical | Restructure within the tier; a tier change is the planner's |
| SEC-10 | A `code` block, or a link whose variable is a reset, verification, magic-link or activation URL, appears only in a T1 email and has no other button or link above it | critical | Put the security action first; such emails are T1 |

Counting: images are `image` blocks, a `hero` with an image, and each product of a
`product_row` (its `limit`, or 4 when none is set). Secondary calls to action are
`button` blocks with `variant: "secondary"` and `text_link` blocks. Alternatives of a
`conditional` are not added together; the larger branch counts.

## What the lint cannot see

- The scans are **patterns**: English word lists plus language-neutral number, currency and percentage forms. In other languages only the numeric forms are caught. A clean scan means nothing matched, not that the copy is accurate.
- Whether a cited fact actually supports the sentence, beyond the numbers matching.
- Claims made in words without numbers ("delivered quickly", "made locally", "loved by customers").
- Whether the subject matches the body's purpose, and whether the tone follows the voice.

These are for the read-through before recording, and for the auditor's review pass and
the reviewer at Gate 3.
