# The S/4-like world

The unit tests of the sample run twice, against two small stand-ins for the system around the code. The ECC-like world has the old tables and returns rows in the order of the key. The S/4-like world changes what the public SAP documentation says has changed, and nothing else.

It is a model of a few paragraphs of documentation. It runs on SQLite, in Node, with the open-source abaplint transpiler. It has never been compared with a real SAP S/4HANA system. A green test in it shows that the code copes with these behaviours. It does not show that the code works on SAP S/4HANA.

| Behaviour | How it is modelled | What it rests on |
|---|---|---|
| Pricing conditions are in PRCD_ELEMENTS, and KONV is empty after the conversion | The test data goes to PRCD_ELEMENTS. KONV exists without rows. V_KONV is a view on PRCD_ELEMENTS. | Simplification List 39.10; the conversion log in SAP Support Content; the SAP post on V_KONV |
| VBUK and VBUP keep old rows and get no new ones | An order that is marked as old gets a row in VBUK, a new one does not. The status is in VBAK and VBAP. | Simplification List 39.8; KBA 3563944 |
| ABAP SQL reads of MKPF and MSEG are redirected | The database client sends `FROM "mseg"` to a view on MATDOC, for SELECT and cursors only | Simplification List 27.5; keyword documentation, Replacement Objects |
| Writes to MSEG are accepted and have no effect | UPDATE goes to the old table, which nobody reads | the same pages |
| Database views and native SQL are not redirected | They never pass through the client that redirects | keyword documentation, Replacement Objects |
| MATNR has 40 characters | The stub of the data element has length 40 instead of 18 | Simplification List 3.22 |
| Without ORDER BY the order is undefined | Rows come back turned around and with neighbours pulled apart | keyword documentation, ORDER BY |

The links are in [rules.md](rules.md).

## What is simplified

- **The tables are stubs.** They have the few fields the sample needs. Lengths and keys of other fields are not claimed to be those of SAP. The key of the MATDOC stub was chosen for the sample.
- **The redirection covers MKPF and MSEG,** because the sample reads no other redirected table.
- **"Undefined order" is made as bad as possible.** A real database often returns rows in a useful order, which is why such code survives its tests.
- **Amounts are not converted.** The real V_KONV brings values into the format of KONV. The stub passes them on.
- **Syntax warnings and errors do not exist here.** Findings of the kind `fails` cannot be shown by running the code.

## A world of your own

`s4r fix --world <folder>` takes any folder with a `world.json`:

```json
{
  "name": "S/4-like",
  "about": "One sentence for the report",
  "folders": ["../../ddic/common", "../../ddic/s4", "../../fixture/s4"],
  "setup": "setup.mjs"
}
```

`folders` hold DDIC objects and test helpers in abapGit format. `setup.mjs` exports `setup(abap, schemas, insert)`, which connects a database, creates the tables from `schemas.sqlite` and changes what should behave differently. The two worlds under `abap/worlds` are short enough to serve as a template.

**Only run code that you trust.** The tests run in a process without your environment variables, which may not write files or start programs. It is not cut off from the network.
