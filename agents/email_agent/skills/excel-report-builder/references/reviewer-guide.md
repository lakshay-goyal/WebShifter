Read this at step 6 of the procedure: paste it to the reviewer (filling in the file path and store name), or adapt it in plain words.

# How to review the email automation workbook

**The file:** `outputs/<store_id>/reports/<store_id>-email-automation.xlsx`. It opens in
Excel, LibreOffice or Google Sheets. The email previews are in
`outputs/<store_id>/previews/`, and the Email Inventory sheet links to each email's
HTML, plain text and preview image.

Nothing in this workbook sends email or changes anything. It describes the proposed
automations so you can approve them, ask for changes or reject them.

## Where to start

1. **Cover** — what is in the package, how many findings there are, and what the colours mean.
2. **Automation Overview** — one row per automation: what starts it, who gets it, when it stops, and whether it is ready.
3. **Sequence Timeline** — the steps of each automation in order, with the waiting time before each email.
4. **Email Inventory** — one row per email and language: subject, preview text, main button, and links to the email itself.
5. **Validation Results** — problems the automatic checks found, and the recommended fix for each.

The other sheets (Triggers and Conditions, Personalization Variables, Brand Design
Tokens, Integration Requirements) are mainly for whoever sets the automations up on the
email platform. Look at them if you want the detail.

## What you can change

Only these columns can be edited; every other cell is locked because it comes from the
package itself.

| Sheet | Column | What to enter |
|---|---|---|
| Automation Overview, Email Inventory | Review status | `Approved`, `Changes requested` or `Rejected` (it starts as `Not reviewed`) |
| Automation Overview, Email Inventory | Reviewer notes | What should change, in your own words |
| Validation Results | Resolution status | `Open`, `Fixed`, `Accepted risk` or `Not applicable`. `Accepted risk` is only for warnings: a critical problem must be fixed |
| Integration Requirements | Owner, Status | Who does the setup work, and how far it is |

Colours always come with a word: green is ready or approved, amber needs attention, red
is blocked or critical.

## Please note

- Consent, legal classification and footer content are drafts for human review, not legal advice. Have someone qualified check them.
- If you want something changed, write it in Reviewer notes and set `Changes requested`. Please do not type changes into the locked cells: they are not read back.
- Do not rename sheets, delete columns or reorder them.

## Returning it

Save the file (any file name is fine) and send it back. Your review statuses and notes
are read in as a list of decisions; each requested change is then made in the package,
the checks run again, and you receive a refreshed workbook. Final approval (Gate 3) needs
every automation and email `Approved` and no critical problem left open.
