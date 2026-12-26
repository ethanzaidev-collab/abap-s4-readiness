# ABAP S/4HANA Readiness

[![tests](https://github.com/ethanzaidev-collab/abap-s4-readiness/actions/workflows/tests.yml/badge.svg)](https://github.com/ethanzaidev-collab/abap-s4-readiness/actions/workflows/tests.yml)

A command line checker for custom ABAP code exported with abapGit. It finds what breaks or silently changes on SAP S/4HANA, says why with a link to the SAP page, and writes patches for the mechanical cases. A patch is accepted only if the ABAP Unit tests of the package still pass and one of them runs the changed line.

> *This is a personal demo project on synthetic data.* **No SAP system was used.** The ABAP sample is invented, and its unit tests run in Node with an open-source transpiler. Nothing here has been activated or run on SAP S/4HANA, SAP HANA or any ABAP server. [What was executed and what was not](#what-was-executed-and-what-was-not) lists it item by item.

SAP's own tools for this job are the ABAP Test Cockpit (ATC) and the Custom Code Migration app. This checker does not replace them. It is for a first look before there is a system, and for a pipeline.

## Demo

![Summary of the report: 20 findings, 13 of them go wrong without an error message; 8 patches accepted, 7 of 19 unit tests green before and 15 after](docs/images/report_summary.png)

The report for the sample package, made by `s4r fix`. 13 of the 20 findings raise no error at all.

| A patch, and the checks it had to pass | A write that is lost, with SAP's pages |
|---|---|
| ![A SELECT on KONV, the patch that reads V_KONV, and six checks beside it](docs/images/report_patch.png) | ![An UPDATE on MSEG that has no effect, why, and links to the Simplification List](docs/images/report_lost_write.png) |

## What it does

- **Checks 15 patterns** in ABAP SQL, native SQL, types, transaction calls, CDS views, database views and database procedures. [docs/rules.md](docs/rules.md) has the sources of each and what it leaves alone.
- **Says what will happen.** Reads and writes are judged separately: a SELECT on MSEG still works and is slower, an UPDATE on MSEG changes nothing that anybody reads, a write to BSIS is expected to fail the syntax check.
- **Makes patches** for five rules and tests each one. For the rest, the finding says why a person has to decide.
- **Reports** to the terminal, as JSON, SARIF 2.1.0 and one HTML file, with severity and size of change. With a baseline file, a pipeline stops on new findings only.
- **Says what it could not read.** A statement the parser does not understand is listed as not checked.
- **Optionally asks a model** about one finding. Off without a key.

| Rule | What happens on SAP S/4HANA | Patch |
|---|---|---|
| `konv-read`, `konv-write` | KONV is empty, conditions are in PRCD_ELEMENTS | reads V_KONV |
| `status-tables` | VBUK and VBUP get no rows for new documents | reads VBAK, VBAP, LIKP, LIPS or VBRK |
| `condition-vakey` | VAKEY and VADAT no longer exist | |
| `material-number-length` | numbers are cut at 18 of 40 characters | `TYPE matnr` |
| `material-document-write`, `material-document-read` | writes to MKPF, MSEG and stock tables are lost, reads are slower | |
| `fi-index-write` | BSIS, BSID and others are views, COEP and others are redirected on reading | |
| `material-ledger-tables` | direct access is no longer allowed | |
| `replaced-transactions` | XD01, MB01, FD32 and others are redirected, replaced or gone | |
| `implicit-order` | no ORDER BY, and the code counts on the order | adds a SORT |
| `native-sql`, `database-hints` | written for another database | removes the hint |
| `view-not-redirected` | own views on moved tables miss the new rows | |
| `pool-cluster-container` | table pools and clusters are gone | |

There is also a small **RAP business object** in [abap/rap](abap/rap), a worklist for such findings: CDS view entities, a managed behavior definition with four actions, and its implementation class. It was only checked statically and has never been activated.

## How it works

```
abapGit export ──► parse      @abaplint/core gives a syntax tree, no search by text
                   │
                   ├─► scope  which name is a variable, an internal table, a type, a constant
                   ▼
                   rules      15, each with its catalogue of tables or transactions
                   │
      s4r check ◄──┤          terminal, JSON, SARIF, HTML, baseline
                   ▼
      s4r fix      patches ──► gate ──► accepted, not proven, or rejected
```

**Names are resolved first.** `MODIFY konv` means the database or an internal table, depending on the declarations. A `vbeln` can be the number of an order, a delivery or a bill, and each has its status in another table. The checker follows types, `LIKE`, includes, header lines, inline declarations and parameters to find out. If they do not tell, there is no patch.

**The gate** takes the patches one at a time. Each has to pass five checks:

1. every statement still parses,
2. the finding is gone,
3. no rule reports anything new, and nothing was suppressed,
4. no unit test that was green is red or missing,
5. a green test runs the changed statement. To find out, the gate puts a failing `ASSERT` in front of it. If no green test turns red, the patch is "not proven" and is not applied.

At the end each accepted patch is taken out again, to name the tests that depend on it.

**The tests run in two worlds.** The abaplint transpiler turns ABAP into JavaScript, with SQLite as the database. The *ECC-like* world has the old tables. The *S/4-like* world changes what SAP's pages say has changed: KONV is empty, new orders get no row in VBUK, reads of MSEG are redirected to MATDOC while writes and database views are not, MATNR has 40 characters, and rows come in no useful order. It is a model of documentation, not of a system; [docs/s4-like-world.md](docs/s4-like-world.md) lists each behaviour, its source and what is simplified.

## Safety

- `check` only reads. `fix` changes files only with `--apply`, and then only by accepted patches; `--patch` writes a file for `git apply` instead.
- Links in the folder are not followed. The report shows all code as text, under a strict content policy.
- Unit tests run in a separate process without your environment variables, which may not write files or start programs. It is not cut off from the network, so **run `fix --world` only on code you trust**.
- Suppressing a finding takes a comment with the rule and a reason: `"s4r:ignore konv-read reads the archive only`.

## Results

**The sample package** has 8 objects and 19 ABAP Unit tests (`s4r fix abap/legacy --world abap/worlds/s4`):

| Version | World | Tests green |
|---|---|---|
| old code | ECC-like | 19 of 19 |
| old code | S/4-like | 7 of 19 |
| old code with the 8 accepted patches | S/4-like | 15 of 19 |
| migrated by hand | S/4-like | 19 of 19 |

The test classes are the same before and after, byte for byte. The ninth patch removes a hint in a report that no test runs, so it stays "not proven". The last four tests need a person: which receipt is the first one, a text written to MSEG, a database view, and a join on VBUK.

**Labelled snippets.** 54 small ABAP objects, labelled by a [guide](evals/LABELING.md) before the first rule was written. The held-out part was scored once, when the rules were finished.

| | Labels | Found | Missed | False alarms | Precision | Recall |
|---|---|---|---|---|---|---|
| Development set | 67 | 67 | 0 | 0 | 1.000 | 1.000 |
| Held-out set | 86 | 81 | 5 | 0 | 1.000 | 0.942 |

Four rules missed something in the held-out set. The other 11 found all of their labels, 4 to 8 each:

| Rule | Labels | Found | Recall | Missed |
|---|---|---|---|---|
| `database-hints` | 4 | 2 | 0.500 | hints in an UPDATE and a DELETE, which the parser cannot read; both are listed as not checked |
| `status-tables` | 7 | 6 | 0.857 | a table name in a variable |
| `replaced-transactions` | 7 | 6 | 0.857 | a transaction code in a variable |
| `implicit-order` | 8 | 7 | 0.875 | a table filled in one method and searched in another |

**The same author wrote the rules, the snippets and the labels.** The split guards against tuning a rule until its examples pass, not against a pattern nobody thought of. Four defects and one label were corrected after the held-out run, [listed in the guide](evals/LABELING.md); the scores did not change.

**Judged by running code.** For `implicit-order` there is a second opinion that shares nothing with the rule: 240 random programs, each run on two databases that differ only in the order of the rows. 68 print something else on the second one, and the rule reports every one of them. It also reports 28 that happen to print the same.

**Public code.** On three open-source projects ([abapGit](https://github.com/abapGit/abapGit) `f0cc99d`, [abap2xlsx](https://github.com/abap2xlsx/abap2xlsx) `ec592a4`, [abapOpenChecks](https://github.com/larshp/abapOpenChecks) `fafdeb5`), `s4r check` read 163,718 statements and reported nothing. A text search agrees: none of them uses the affected tables. This says something about false alarms only.

### What was executed and what was not

| Part | Executed | Only checked statically, or not at all |
|---|---|---|
| Checker, gate, reports | in Node 22 and 24, by the tests | |
| Sample package, old and migrated | its unit tests, in Node on SQLite | never on an ABAP server |
| Behaviour of SAP S/4HANA | | modelled after SAP's pages, never compared with a system |
| Findings of the kind "fails" | | a transpiler has no SAP syntax check; they rest on the pages alone |
| RAP object | the class with the status rules, 3 unit tests | CDS, behavior definition, handler and service: parsed, and names compared across files |
| SARIF | validated against the OASIS schema | not uploaded to GitHub code scanning |
| Questions to a model | against a stand-in | Not measured. No real model was called |

## What is sent to the model

Nothing, unless you set `ANTHROPIC_API_KEY` and run `s4r explain`. Then one request goes to the Claude API: the finding, the description of the rule, and the one method, form or function it is in, without comments. Names, literals and logic of that procedure do leave your machine. `--show-prompt` prints the request and sends nothing.

The answer is an explanation and perhaps a patch. That patch goes through the same gate and is never applied for you. How good the answers are: **Not measured.**

## Run it

Needs Node 22.13 or later and git. No key, no SAP system.

```bash
npm ci
npm run build

node dist/cli.js check abap/legacy --fail-on never
node dist/cli.js check abap/legacy --fail-on never --html report.html --sarif report.sarif

npm run fetch:openabap     # open-source ABAP standard classes, one fixed commit
node dist/cli.js fix abap/legacy --world abap/worlds/s4 --html report.html --patch fixes.patch
```

For your own code, give `check` the folder of an abapGit export. Without `--world`, `fix` cannot prove a patch.

In a pipeline, stop on what is new:

```bash
node dist/cli.js check src --write-baseline s4r-baseline.json --fail-on never
node dist/cli.js check src --baseline s4r-baseline.json --fail-on error --sarif s4r.sarif
```

Exit code 0 means nothing to stop for, 1 findings at or above `--fail-on`, 2 wrong use or input that cannot be read.

## Tests

```bash
npm run lint && npm run typecheck && npm run lint:abap
npm test                                 # 313 tests, 1 to 2 minutes
npm run eval -- held-out                 # scores the snippets again
```

- Each table of the catalogue is tried in 32 forms of statement, written in 5 ways, each transaction in 6 forms. What is expected was typed in a second time, not taken from the catalogue.
- Patches that look right and are wrong are offered to the real gate and have to be turned down.
- The rules and the gate were also broken on purpose, one change at a time, to see whether a test notices.
- CI runs this on Node 22 and 24, validates the SARIF file and tries the patches with git.

## Known limits

- **No SAP system was used.** Findings and patches have to be confirmed on the release you go to. V_KONV, for example, is described by SAP; that its columns fit every use was not checked.
- **ATC knows far more.** It uses SAP's simplification database and has quick fixes for several of the same cases: material number length, KONV, VBUK and VBUP, and missing ORDER BY ([Custom Code Migration Guide 2022](https://help.sap.com/doc/9dcbc5e47ba54a5cbb509afaa49dd5a1/2022.001/en-US/CustomCodeMigration_EndtoEnd.pdf), p. 72). The Custom Code Migration app also finds code nobody uses. What this adds is a check without a system and a unit test behind each patch.
- **15 patterns are few.** No finding does not mean ready.
- **The sources are public pages,** mainly the Simplification List for SAP S/4HANA 2023 and the keyword documentation 7.58. SAP Notes need a login and were not read; three Knowledge Base Articles were read as previews.
- **An object is read on its own,** without the constants and types of others. A name in a variable is not guessed. `implicit-order` sees tables filled with INTO TABLE, within one procedure, and not those inside a structure. It follows the text, not the branches.
- **Not reported:** INSERT or MODIFY of whole rows into tables that hold master data and stock, reads of MARC, SELECT ... UP TO n ROWS without ORDER BY, and the length of fields in your own tables.
- **Macros** are expanded, but an offset or length inside one is missed, and nothing in them is patched.

## Adapting it

- **Another table or transaction:** add it to [src/catalog.ts](src/catalog.ts) with its source, and to the list in `tests/access.test.ts`.
- **Another rule:** one object in [src/rules](src/rules). A test insists on a source from SAP's documentation and on labelled snippets.
- **Your own tests as proof:** `fix --world` takes any folder with a `world.json`, stubs of the DDIC objects your code uses, and how the database should behave.

## Project layout

```
src/            checker: abap/ (tree, scopes, SQL), rules/, fix/ (patches, gate, harness), report/, ai/
abap/legacy     the sample as it was, with its unit tests
abap/migrated   the same after the migration
abap/worlds     the two worlds; ddic/ holds stubs with a few fields each, written for this project
abap/rap        the RAP business object
evals/          labelling guide, snippets, stored scores
tests/          tests of all of it
docs/           rules with sources, the S/4-like world, images
```

## License

[MIT](LICENSE). It builds on [abaplint](https://github.com/abaplint/abaplint) with its transpiler, runtime and SQLite client (MIT), and on [open-abap-core](https://github.com/open-abap/open-abap-core) (MIT), fetched at a fixed commit. No SAP software is included or needed.

SAP and other SAP products are trademarks of SAP SE. This project is not affiliated with or endorsed by SAP.
