# Input guide

Read this at step 2. It lists every field of `business-profile.json`, whether the operator must supply or confirm
it, and where a value may come from when they did not. The classes and discovery sources are those of PRD §9.1;
the statuses are those of PRD §9.3.

## Statuses

| Status | Meaning (PRD §9.3) | May be used in email copy? |
|---|---|---|
| `user_provided` | Stated by the operator in the brief or conversation | Yes |
| `verified` | Found on the business's own site or a supplied document, with URL and quoted evidence | Yes |
| `inferred` | Derived from indirect signals | Only for non-protected values (tone, personas, description) |
| `needs_confirmation` | Required but unknown, or inferred for a protected category | No. Blocks any email that needs it |

`inferred` never silently becomes `verified`. Promotion happens only when the operator confirms: the status becomes
`user_provided`, the source `{ "type": "operator" }`, and `confirmed_at` records when (PRD §9.3).

`needs_confirmation` always has `"value": null`. Put a candidate value in `"suggestion"`, never in `"value"`.

## Source types

| `source.type` | Use for | Also record |
|---|---|---|
| `brief` | A value written in the brief file | — |
| `operator` | An answer or correction given in conversation | `confirmed_at` when it confirms a suggestion |
| `website` | A value quoted from a captured page (a snapshot fact) | `url`, `evidence`, `captured_at` (the snapshot's) |
| `snapshot` | A value read from snapshot data that is not page text: `platform`, `meta`, `signals`, structured data | `evidence` naming the field, for example `"JSON-LD Organization.name: Northwind Coffee"`; `url` of the page when `verified` |
| `document` | A value quoted from a supplied document | `document` (its name or path), `evidence` |

## Fields

Class: **M** mandatory (the operator must supply it) · **C** mandatory to confirm (may be suggested, must be
confirmed) · **D** discoverable · **O** optional.

| Profile field | Class | If the operator did not supply it | May be `inferred`? |
|---|---|---|---|
| `website_url` | M | — (the run cannot start without it) | — |
| `store_id` | — | Equals the output directory name; never changed here | — |
| `identity.business_name` | D | Site title, JSON-LD `Organization` name, footer → `verified` with the snapshot field as evidence | Yes, when only a title suggests it |
| `identity.description` | D | Meta description, About page | Yes |
| `identity.legal_name` | O (protected) | Only from a quoted statement or the operator | No |
| `business_model` (`b2c`, `b2b`, `both`) | C | Signals such as a trade login, "wholesale" wording, hidden prices give a **suggestion** only | No — `needs_confirmation` + `suggestion` |
| `platform.commerce` | D | The snapshot's `platform` → `verified` with its `signals_used` as evidence when its confidence is `high`; otherwise `inferred`. Shown at Gate 1 for confirmation | Yes |
| `platform.email` | M | Not reliably discoverable. Ask | No — `needs_confirmation` |
| `markets` (ISO country codes) | C | Currency and shipping pages give a **suggestion** only; needed for compliance rules | No — `needs_confirmation` + `suggestion` |
| `languages` | D | `lang` attribute (`meta.lang`), locale switcher; confirm which to generate | Yes |
| `currency` | D | Stated currency; structured data | Yes |
| `consent.model` (`single_opt_in`, `double_opt_in`, `soft_opt_in`, `none`) | C | Signup forms and the privacy policy give hints only; the consent model must be confirmed | No — `needs_confirmation` + `suggestion` |
| `consent.notes` | O | Operator's description of how consent is collected | No |
| `sender.from_name` | M for commercial email | The business name may be offered as a suggestion | No |
| `sender.from_address`, `sender.reply_to` | M for commercial email | Sending addresses cannot be guessed. Ask | No |
| `sender.postal_address` | M for commercial email | May be `verified` from a snapshot fact of category `postal_address`; otherwise ask | No |
| `voice` (`traits`, `avoid`, `examples`) | O | Inferred from site copy as described in `site/analysis-notes.md`; confirmed at Gate 1 | Yes |
| `design_direction` | O | Defaults to "match the website"; record the default as `inferred` | Yes |
| `personas` | O | Inferred, low confidence | Yes |
| `products` (`categories`) | D | Navigation and collection names | Yes |
| `integrations.custom_events` | D in part | Platform events come from the platform; **custom events must be stated** by the operator | No |
| `requirements.requested_scenarios`, `excluded_scenarios` | O | Empty lists: the planner then uses the recommended set for the business model | — |
| `business_calendar` (`timezone`, `working_days`) | O | From the operator only; omit when unknown | — |
| `link_domains` | O | Defaults to the website host | — |
| `facts[]` — policies (returns, shipping, warranty) | D | Policy pages, with evidence: copy the snapshot's facts | No (protected) |
| `facts[]` — active promotions | **Never inferred** | Must be supplied by the operator | No |

Fields the schema does not list are not added. `approval` is informational; the manifest holds approvals.

## Reading the snapshot

Read only these parts of `site/site-snapshot.json`:

| Snapshot field | Feeds |
|---|---|
| `facts[]` (`category`, `value`, `url`, `evidence`) | `facts[]` with status `verified`; a `postal_address` fact also feeds `sender.postal_address` |
| `platform` | `platform.commerce` |
| `meta.title`, `meta.description`, `meta.lang` | `identity.business_name` (suggestion or `inferred`), `identity.description`, `languages` |
| `structured_data` (`Organization.name`) | `identity.business_name` → `verified`, evidence `"JSON-LD Organization.name: <name>"` |
| `signals` | Hints only: a suggestion for `business_model`; a question to ask about `platform.email` |
| `capture_gaps` | What could not be read — say so in the Gate 1 summary |

Copy `url` and `evidence` from a snapshot fact character for character. The toolkit re-checks the evidence against
the captured page text (PROF-05); an edited quotation fails.

## Asking the operator

One message, all open items, grouped. For each: what is needed, the suggestion if there is one, and what it blocks.

| Unknown | It blocks |
|---|---|
| `platform.email` | The plan and the handoff: which events and features exist depends on it |
| `markets` | The plan: consent and compliance rules are per market |
| `business_model` | The plan: which scenarios apply |
| `consent.model` | The plan: which commercial emails may be sent, per market |
| `sender.from_name`, `sender.from_address` | Every email's sender identity |
| `sender.postal_address` | Every commercial email (SEC-5: a postal address resolved from a `user_provided` or `verified` fact) |
| A policy fact (returns, shipping, warranty) | Only the sentences that would state it: the copywriter omits them or links to the policy (PRD §9.4) |

Example:

> I need five things before the profile can be approved:
> 1. **Email platform** — which service sends your marketing and order emails (for example Klaviyo, Shopify Email)?
> 2. **Markets** — which countries do you sell to? The site prices in USD and ships within the United States, so my suggestion is US only.
> 3. **Consent** — how do customers opt in to marketing email (single opt-in, double opt-in, soft opt-in)?
> 4. **From address and reply-to** — the addresses emails are sent from.
> 5. **Postal address** — the contact page shows "100 Roastery Lane, Portland, OR 97201, USA". Use that?
>
> Anything you leave open stays marked "needs confirmation"; I will tell you which emails that holds back.
