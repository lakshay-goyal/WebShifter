# How the two Pinterest repositories fit together

`Pinterest Agent` is the one-time launch and handoff tool. `Pinterest Agent
Premium` is the separately operated recurring service. Each is an independent
Git repository and Python package with its own configuration, examples, tests
and dependency lock. Neither imports code from the other checkout.

| Capability | One-time delivery | Premium delivery |
|---|---|---|
| Profile, ownership and account permissions | Setup checklist and supplied verification evidence | Readiness review and outstanding work |
| Merchant-owned catalog synchronization | Native connection instructions and validated catalog | Repeated supplied-catalog health review |
| Search themes and seasonal ideas | Initial evidence-based strategy and calendar | Repeated evidence-based theme and product planning |
| Boards | Initial names, descriptions and mapping | Expansion and optimization proposals |
| Creative | Editable branded templates and launch drafts | Fresh draft variations for selected products |
| Publication | Individually selected and approved launch Pins | Individually selected approved jobs on a due schedule |
| Tracking | Configuration/test instructions and evidence | Coverage and conversion evidence review |
| Measurement | Baseline from supplied evidence | Daily checks and weekly/monthly reviews |
| Experiments | No continuing service | Explicit hypotheses and cautious evidence assessment |
| Ads | Optional initial readiness/proposal | Optional plan, evidence and budget recommendations |
| Handoff | Portable artifacts and merchant operating instructions | Repeated reports and approval records |

Code generation does not establish merchant account readiness. A successful
offline run means that the artifacts passed the local workflow, not that a site
was claimed, a native app was installed, tracking was validated in Pinterest or a
Pin was published. See the README and platform reference guide for activation.

## Vocabulary for someone new to the code

- **Domain model:** a validated Python record representing a product, Pin, report
  or job; it does not make network requests.
- **Port:** a small typed contract describing what a service needs from another
  component. Tests and live code can provide different implementations.
- **Adapter:** an implementation that translates an external file, database or
  API into that contract.
- **Feature service:** a class doing one business job, such as checking product
  data or planning boards. Its constructor receives its dependencies.
- **Factory:** the composition point that selects registered implementations and
  wires their dependencies together.
- **Workflow graph:** the ordered steps and conditional routes connecting feature
  services. It coordinates work and does not grant publication approval.
- **Draft:** proposed content that has not been authorized for publication.
- **Approval:** an operator's selection of an exact Pin version and destination.
- **Dry run:** a local preview; it is never proof of an external publication.
- **Uncertain submission:** an operation that may have reached Pinterest but has
  no reliable receipt; hold it for investigation instead of blindly retrying.

## Why there is some duplication

Independent repositories deliberately carry their own contracts and adapters so
either can be cloned, installed and operated alone. If the same foundation later
changes frequently, extract a versioned shared package with contract tests. Do
not introduce relative imports or filesystem symlinks into the sibling checkout;
those make a repository fail when delivered to a client independently.
