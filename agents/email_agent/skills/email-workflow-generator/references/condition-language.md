# Condition language

Read before writing any condition (procedure step 5). Source: PRD §18.5. Conditions are
a small JSON structure — never free text, never code. They appear in `audience.segment`,
`entry.filter`, `guard`, `exit_conditions[].when` and `steps[type=branch].cases[].when`.

## Grammar

A condition is exactly one of:

| Form | Meaning |
|---|---|
| `{ "all": [ … ] }` | Every member holds |
| `{ "any": [ … ] }` | At least one member holds |
| `{ "not": … }` | The member does not hold |
| `{ "fact": "<path>", "op": "<operator>", "value": <literal> }` | A fact test |
| `{ "event_occurred": { "event": "<catalogue event>", "since": "<point>", "match": { … } } }` | An event test |

| Element | Allowed values |
|---|---|
| Combinators | `all`, `any`, `not` — nesting depth at most 3 |
| `fact` | A declared variable path, or a built-in: `run.step_count`, `run.elapsed`, `consent.marketing_email`, `recipient.suppressed` |
| `op` | `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `not_in`, `contains`, `exists`, `not_exists` |
| `event_occurred` | `event` (catalogue name), `since` (`run_start`, `trigger_time`, or an ISO 8601 duration lookback such as `P7D`), optional `match` |
| Literals | String, number, boolean, or an array of these. Money is a number in the store currency's major unit, with the currency declared in the profile. |

Operators are type-checked against the variable registry during validation (rule WF-05).

| Operator | Variable types | Literal |
|---|---|---|
| `eq`, `neq` | `string`, `url`, `date`, `number`, `money`, `boolean` | Same kind as the variable: a string, a number, or a boolean |
| `gt`, `gte`, `lt`, `lte` | `number`, `money`, `date`; the built-in `run.elapsed` | A number; a date string; an ISO 8601 duration for `run.elapsed` |
| `in`, `not_in` | `string`, `url`, `date`, `number`, `money` | An array of literals of the variable's kind |
| `contains` | `array` (has this member); `string` (has this substring) | A single literal |
| `exists`, `not_exists` | Any | No `value` |

Built-in facts: `run.step_count` (number), `run.elapsed` (duration),
`consent.marketing_email` (boolean), `recipient.suppressed` (boolean). They need no
declaration. Every other fact must be declared in `variables`.

`match` maps a property of the other event to a literal or to a value of this run. A
value that starts with `$` refers to a declared variable: `{ "customer.email": "$checkout.email" }`
means "the other event's customer email equals this run's checkout email".

**Depth.** Count the combinators on the deepest path. `all` → `any` → `not` → test is
depth 3 and allowed; a fourth combinator is not. If a condition needs more, split the
logic into a `branch` step.

## Examples

The guard of every commercial workflow:

```json
{ "all": [
  { "fact": "consent.marketing_email", "op": "eq", "value": true },
  { "fact": "recipient.suppressed", "op": "eq", "value": false } ] }
```

The guard of a transactional workflow:

```json
{ "all": [ { "fact": "recipient.suppressed", "op": "eq", "value": false } ] }
```

An exit condition on an event (abandoned checkout ends when the order is placed):

```json
{ "id": "order_placed", "description": "The shopper completed an order.",
  "when": { "event_occurred": { "event": "order.placed", "since": "trigger_time",
                                "match": { "customer.email": "$checkout.email" } } },
  "outcome": "converted" }
```

An exit condition on a state:

```json
{ "id": "items_unavailable", "description": "All items in the checkout are out of stock.",
  "when": { "fact": "checkout.all_items_unavailable", "op": "eq", "value": true },
  "outcome": "cancelled" }
```

An entry filter with nesting (first-time customers with a basket worth at least 20, or tagged VIP, who have not ordered since the run started):

```json
{ "all": [
    { "fact": "customer.orders_count", "op": "eq", "value": 0 },
    { "any": [
        { "fact": "checkout.total_price", "op": "gte", "value": 20 },
        { "fact": "customer.tags", "op": "contains", "value": "vip" } ] },
    { "not": { "event_occurred": { "event": "order.placed", "since": "run_start",
                                   "match": { "customer.id": "$customer.id" } } } }
] }
```

A branch case:

```json
{ "id": "branch_value", "type": "branch",
  "cases": [ { "when": { "fact": "checkout.total_price", "op": "gte", "value": 100 }, "next": "send_2_high_value" } ],
  "default": "send_2" }
```

A lookback: "no order in the last 30 days" (the amounts in these examples illustrate the syntax; real values come from the operator):

```json
{ "not": { "event_occurred": { "event": "order.placed", "since": "P30D", "match": { "customer.id": "$customer.id" } } } }
```

## Anti-examples

| Wrong | Why | Instead |
|---|---|---|
| `"when": "customer has not ordered yet"` | Free text | `{ "fact": "customer.orders_count", "op": "eq", "value": 0 }` |
| `{ "expr": "checkout.total_price > 100 && customer.vip" }` | An expression; the language has none | `{ "all": [ { "fact": "checkout.total_price", "op": "gt", "value": 100 }, { "fact": "customer.is_vip", "op": "eq", "value": true } ] }` with both variables declared |
| `{ "fact": "checkout.total_price", "op": "gt", "value": "100" }` | A money variable compared with a string | `"value": 100` |
| `{ "fact": "checkout.line_items", "op": "gt", "value": 0 }` | `gt` on an array | Declare and test a count: `{ "fact": "checkout.line_items_count", "op": "gt", "value": 0 }` |
| `{ "fact": "checkout.email", "op": "exists", "value": true }` | `exists` takes no value | `{ "fact": "checkout.email", "op": "exists" }` |
| `{ "fact": "customer.lifetime_value", "op": "gte", "value": 500 }` with no such variable declared | Undeclared fact | Declare the variable if the event or profile can supply it; otherwise leave the test out and note the need in `integration.notes` |
| `{ "event_occurred": { "event": "order.completed", "since": "trigger_time" } }` | `order.completed` is not a catalogue event | Use the catalogue name `order.placed` |
| `{ "event_occurred": { "event": "order.placed", "since": "7 days" } }` | `since` is not `run_start`, `trigger_time` or an ISO duration | `"since": "P7D"` |
| `{ "any": [ { "fact": "consent.marketing_email", "op": "eq", "value": true }, … ] }` as a guard | Consent is only one alternative, so it does not guard | Put the consent test directly in the guard's `all` list |
| `{ "fact": "consent.marketing_email", … }` in a transactional workflow | Service email must not depend on marketing consent | Remove it; guard on `recipient.suppressed` only |
| `{ "all": [ { "any": [ { "not": { "all": [ … ] } } ] } ] }` | Four combinators deep | Flatten, or move part of the logic into a `branch` step |
| A condition that names a platform's tag, list or segment | Platform names do not belong in workflow files | Declare a neutral variable (`customer.tags`) and test it |

If the operator asks for logic the language cannot express (arithmetic across facts,
counting events, comparing two variables with each other), say so, offer the nearest
expressible form, and record the request under open points in `workflows/README.md`.
