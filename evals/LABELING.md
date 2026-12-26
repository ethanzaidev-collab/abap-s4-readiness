# Labelling guide

Written before the rules existed. It says what counts as a finding, so that a label is a decision about ABAP and SAP S/4HANA and not about what the checker happens to do. Rules, labels and snippets come from the same author; see "How far to trust this" below.

## Format

A label is a comment on a line of the statement it belongs to:

```abap
SELECT kposn kwert FROM konv INTO TABLE lt_konv   "@ konv-read wrong-result
  WHERE knumv = ls_vbak-knumv.
```

`"@ rule effect`, several separated by `;`. In CDS sources the comment starts with `//@`, in abapGit XML with `<!--@ ... -->`, where it stands for the whole object. A finding matches a label if the rule is the same and the label's line lies inside the statement that was reported. There is at most one finding per rule and statement. Everything without a label is expected to stay silent.

## Effects

| Effect | Meaning on SAP S/4HANA | Noticed by itself? |
|---|---|---|
| `fails` | does not pass the syntax check, or ends in an error at run time | yes |
| `wrong-result` | runs without an error and works with missing, stale or cut data | no |
| `no-effect` | the write runs without an error and nothing in the application sees it | no |
| `changed` | SAP has replaced what is called, or says not to use it any more; what happens is no longer the same | sometimes |
| `check` | cannot be decided from the source; a person has to look | - |
| `slower` | same result, more work for the database | sometimes |
| `cleanup` | no influence on the result | - |

## Rules

| Rule | Counts | Does not count |
|---|---|---|
| `konv-read` | ABAP SQL that reads KONV: FROM, JOIN, subquery, cursor, or a literal in a dynamic FROM | types and structures based on KONV; an internal table called `konv`; KONH, KONP |
| `konv-write` | INSERT, UPDATE, MODIFY, DELETE on KONV | changes to internal tables |
| `status-tables` | ABAP SQL that reads (`wrong-result`) or writes (`no-effect`) VBUK or VBUP | types based on them |
| `condition-vakey` | VAKEY or VADAT of a condition header table (KONH, NACH, KOND3, KONDN, KONHM, J_3GPRLHD, WIND), in SQL, in a type, or as a component of a structure typed with the table | a field of that name in a structure of one's own; KONH without these fields |
| `material-number-length` | an 18-character variable or component that takes a material number; an offset or length that cuts one at 18 | 18-character fields that hold something else; 40-character ones; `TYPE matnr` |
| `material-document-write` | writes to MKPF, MSEG and the tables that hold nothing but stock; UPDATE ... SET of a stock or valuation quantity (MARD-LABST; LBKUM, SALK3, SALKV, VKSAL of MBEW, EBEW, OBEW, QBEW) | master data attributes of the same tables |
| `material-document-read` | SELECT from MKPF, MSEG or a stock table: `slower`; with FOR UPDATE: `wrong-result`, because that access is not redirected | MARC, which is mostly read for master data |
| `fi-index-write` | writes to an FI or CO table that is now a view of the same name (`fails`) or is redirected on reading (`no-effect`) | reads: they work |
| `material-ledger-tables` | any ABAP SQL on the former material ledger tables: `changed`, because SAP says that no access is allowed and not what happens to it | the access function modules |
| `replaced-transactions` | CALL TRANSACTION, LEAVE TO TRANSACTION or ABAP4_CALL_TRANSACTION with a code that is redirected or replaced (`changed`) or no longer available (`fails`), given as literal or constant | the same characters in any other literal |
| `implicit-order` | a SELECT without ORDER BY into a standard table that is then read with BINARY SEARCH, stripped with DELETE ADJACENT DUPLICATES, read at a fixed index, or grouped with AT NEW / AT END OF, with nothing in between that sorts it | sorted and hashed target tables; tables sorted before use; a plain LOOP |
| `native-sql` | EXEC SQL and ADBC: `check`; `wrong-result` if the statement names a table whose data has moved | ABAP SQL |
| `view-not-redirected` | a CDS view, DDIC database view or AMDP method that reads a table whose data has moved | views on other tables |
| `pool-cluster-container` | table pools and clusters (ATAB, CDCLS, RFBLG, DOKCLU) and their repository tables (DD06L, DD06T, DD16S, DD06V, DD06VV, DD16V) in SQL or as a type | the logical tables, such as BSEG or CDPOS |
| `database-hints` | `%_HINTS` for a database other than SAP HANA | hints for HDB |

A statement can carry several labels. A SELECT that joins two affected tables of one rule carries one.

## How far to trust this

One author wrote the guide, the snippets, the labels and the rules. The split into `dev` and `held-out` guards against tuning a rule until its examples pass. It does not guard against the author overlooking a pattern altogether, and the snippets are short and invented, not a customer's code. The numbers say how the rules do on these snippets and nothing about a real system.

The held-out snippets were committed together with this guide, before the first rule, and are run once, when the rules are frozen. That run is stored in `evals/results/held-out.json` and is never written again; the README says what it missed. None of the misses was used to change a rule.

Four defects were corrected after that run. They were found by breaking the rules on purpose and looking whether a test notices, not in the snippets:

- A subquery was read as a part of the SELECT around it, so its fields and tables were mixed up with the outer ones, and a subquery in an UPDATE or DELETE was not read at all.
- Fields behind GROUP BY were taken for columns of the result, so a SORT could name a column that is not there.
- `implicit-order` knew that a function or a FORM may sort a table it can change, and did not know it of a method.
- `status-tables` offered a patch for a SELECT whose field list is only known at run time.

One label was corrected as well, in a review after the run: a call of VKM1 had been labelled `fails`, because the Simplification List has VKM1 and VKM4 among the transactions that are not available. SAP's support articles describe both on SAP S/4HANA, so the label and the rule now say `changed`.

The scores of both sets were the same before and after, and a test compares each new state of the rules with the stored scores.
