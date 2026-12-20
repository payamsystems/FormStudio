# First Vertical Workflow — Acceptance Matrix

**Status:** Planned verification. No rows are marked passed until evidence is attached.

| Area | Scenario | Evidence required | Related Jira |
|---|---|---|---|
| Template | Load and validate invoice template | Valid/invalid package fixtures and validator output | FORM-11, FORM-17 |
| Form | Required fields and line-item validation | Automated tests and UI behavior | FORM-11, FORM-18 |
| Calculation | Discounts, tax configuration, rounding | Deterministic input/output fixtures | FORM-11, FORM-18 |
| Localization | Persian, English and mixed direction | RTL corpus results | FORM-12, FORM-21 |
| Document model | Serialize/deserialize document tree | Round-trip tests | FORM-20 |
| Layout | Tables, long text and pagination | PDF visual + semantic comparison | FORM-21, FORM-22 |
| PDF | Export with provenance metadata | Sample PDF and metadata assertions | FORM-22 |
| Print | Print preview and target printer path | Print test record | FORM-22 |
| Offline | Create/edit/read without network | Offline test log | FORM-32, FORM-33 |
| Recovery | Close/reopen and backup/restore | Restored workspace and integrity report | FORM-34 |
| Reproducibility | Historical record uses pinned template version | Version/provenance assertions | FORM-23 |

## Exit rule

The first vertical workflow is not complete until every critical row has reproducible evidence. Deferred rows must have an explicit owner, reason and release impact.
