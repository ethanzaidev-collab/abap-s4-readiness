# Portfolio entry

The fields below are kept within the limits of a typical portfolio form: a title of up to 70 characters, a role of up to 100, a description of up to 600, and up to five skills. For forms that take only 40 and 300 characters for title and description, a shorter pair is here as well. The figures are those of the README. A test compares them and counts the characters.

## Title

ABAP S/4HANA Readiness Checker: Findings, Sources, Tested Patches

(65 characters)

Shorter: ABAP Checker for S/4HANA Migration (34 characters)

## Your role

AI Developer (personal demo project, built end to end)

(54 characters)

## Description

A checker for custom ABAP code that is to move to SAP S/4HANA. It reads an abapGit export, without an SAP system, and finds 15 patterns that break or silently change: KONV, VBUK, MSEG, material number length, missing ORDER BY and more, each with a link to SAP's own page. Mechanical cases get a patch, accepted only if the ABAP Unit tests still pass and one of them runs the changed line. On held-out snippets it found 81 of 86 labels, with no false alarm. Reports: HTML, JSON, SARIF. Personal demo on synthetic data. It does not replace SAP's ATC and has not been run against a real system.

(591 characters, plain text)

Shorter:

Checks custom ABAP code for SAP S/4HANA without an SAP system: 15 patterns, each with SAP's own source, and patches that have to pass ABAP Unit tests. Held-out snippets: 81 of 86 found, no false alarm. Personal demo on synthetic data, not run against a real system.

(265 characters)

## Skills to tag

ABAP, SAP S/4HANA, TypeScript, Static Code Analysis, Test Automation

Pick the closest names the form offers.

## Content, in this order

1. Cover image: `docs/images/report_summary.png` (what the report says about the sample package, and what the patches did to its tests).
2. `docs/images/report_patch.png` (a patch and the checks it passed)
3. `docs/images/report_lost_write.png` (a write that is lost, and SAP's pages on it)
4. Link: https://github.com/ethanzaidev-collab/abap-s4-readiness

There is no video in this version. The images are 2400 pixels wide; check in the preview what the cover's crop leaves out.

## Longer description

Too long for the portfolio form. For a proposal, a cover letter or a profile that allows more.

**Problem.** When a company moves from SAP ERP to SAP S/4HANA, tables its own ABAP code relies on are replaced or behave differently. The dangerous part is not what fails. It is the SELECT that now returns nothing, the UPDATE that nobody reads, and the material number that loses its end, all without an error message.

**Solution.** I built a command line checker in TypeScript that reads an abapGit export and needs no SAP system. It works on a syntax tree and resolves names, so it can tell a database table from an internal table of the same name, a read from a write, and an order number from a delivery number. Each of its 15 rules names the SAP page it rests on and says what will happen: wrong result, lost write, error, or just slower. For five rules it makes patches. A patch counts only if the code still parses, the finding is gone, nothing new is reported, no ABAP Unit test turns red, and a green test runs the changed line. The unit tests run in Node, against a small model of what SAP documents as changed.

**Result.** The invented sample package passes all 19 unit tests in the old world and 7 in the S/4-like one. The 8 patches that were accepted bring it to 15, and the version migrated by hand to 19. On snippets that were labelled before the rules were written and scored once, the checker found 81 of 86 labels, with no false alarm. The same author wrote rules and snippets, and the README says so, along with what was missed. For code that relies on the order of rows, 240 random programs run on two databases gave an independent check: all 68 that really depend on it were reported. The repository also has a small RAP business object, checked statically only.

**Stack.** TypeScript, Node, abaplint parser and transpiler, ABAP and ABAP Unit, SQLite, CDS and RAP, SARIF, GitHub Actions. An optional part asks Claude about a single finding; it is off without a key and has not been measured.

This is a personal demo project on synthetic data. No SAP system was used. SAP's own tools for the task are the ABAP Test Cockpit and the Custom Code Migration app, and this does not replace them.
