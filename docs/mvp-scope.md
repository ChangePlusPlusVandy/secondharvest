# SOP and policy library MVP scope

**Status:** Proposed for client review. Record the review outcome and remaining decisions here before treating the proposals as requirements. See [issue #1](https://github.com/ChangePlusPlusVandy/secondharvest/issues/1).

The MOU scope recorded in issue #1 is a searchable library of current procedures and related resources organized by department or functional area. Inspections, training tracking, corrective actions, recurring tasks, and dashboards are deferred to later milestones.

## Pilot content

Use these [synthetic scaffold examples](../src/features/library/demo-data.ts) to walk through the pilot. Ask the client to confirm which departments will participate, nominate an owner for each, and select approved representative documents for the pilot.

| Proposed pilot area | Example document types and titles | Content owner to confirm |
| --- | --- | --- |
| Operations | SOP (*Sample operating procedure*) and related resource (*Sample reference link*) | Operations content owner |
| People & onboarding | Policy (*Sample staff policy*) | People & onboarding content owner |

Record approved department and document types and owner roles here. Keep real files, sensitive titles, and personal data in the client’s approved systems.

## Access, resources, and search

| Proposed permission | Staff reader | Department editor | Department publisher |
| --- | --- | --- | --- |
| Read current entries in approved departments | Yes | Yes | Yes |
| Create and update drafts in assigned departments | — | Yes | Yes |
| Publish and archive in assigned departments | — | — | Yes |

Confirm which client roles map to each column, whether ordinary staff can read across departments, and who grants and revokes access. Confirm whether one person may hold both editing and publishing permissions.

- **Resources.** Start with private PDF uploads up to 10 MiB per file and HTTPS external links. Each entry points to one file or one link. Confirm which resource types the client needs, whether DOCX or other formats are required, and whether the limit fits the pilot files. External sites manage their own access.
- **Search.** Search titles, summaries, and tags case-insensitively and combine search with a department filter. Confirm which metadata fields matter to staff and whether they need to search inside documents. PDF and Word text extraction stay outside the proposed MVP unless the client adds them explicitly.
- **Minimum fields.** Require title, summary, department or functional area, document type, and a file or link. Tags are optional. Record status and update time, and show the version label and effective date for the current revision. Confirm the required fields and whether future effective dates are needed.
- **Current version and approval.** Propose one current revision per entry. Publishing a replacement makes it current and preserves the previous revision for authorized staff. Drafts and archived entries stay out of current staff views. Confirm who can see prior revisions, how long to retain them, and whether publishing by the designated role is sufficient or a separate approval is required.

## Pilot acceptance

| Scenario | Expected result under the proposal |
| --- | --- |
| A staff reader searches by title, summary, or tag and filters by department. | Results contain matching current entries from departments the reader may access. |
| A reader opens a current SOP and a related resource. | The detail page identifies the current revision and opens the protected PDF or clearly labeled external link. |
| A department editor drafts a replacement policy and a publisher publishes it. | Staff see the previously current version until publication, then see exactly one current revision. Authorized staff can retrieve the prior revision. |
| A publisher archives an entry. | It disappears from staff search and browsing, and its old detail URL no longer exposes it to ordinary readers. |
| A signed-out visitor or a reader without department access tries a direct detail or file URL. | The request exposes no entry metadata or protected file. A reader also cannot create, publish, or archive through a direct request. |

**Client reviewer:** Pending nomination of a client representative authorized to approve the scope and accept the pilot. Before closing issue #1, record the reviewer’s role, decision date, approved choices, and any remaining decisions with an owner. Use [issue #11](https://github.com/ChangePlusPlusVandy/secondharvest/issues/11) to record pilot results and release acceptance.
