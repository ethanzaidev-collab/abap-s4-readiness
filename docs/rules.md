# Rules

Made from the code with `s4r rules --markdown`. Every page under a rule was opened on 2026-12-26. SAP Notes are behind a login and were not read; where a source names a note, look it up there before you act on a finding.

| Effect | In reports | Meaning |
|---|---|---|
| `wrong-result` | Wrong result | Runs without an error and works with missing, stale or cut data. |
| `no-effect` | Write is lost | The write runs without an error and nothing in the application sees it. |
| `fails` | Fails | Does not pass the syntax check, or ends in an error at run time. |
| `changed` | Replaced | SAP has replaced it or says not to use it any more. What happens is no longer the same. |
| `check` | Needs a look | Cannot be decided from the source. |
| `slower` | Works, slower | Same result, more work for the database. |
| `cleanup` | Clean up | No influence on the result. |

## konv-read

**Pricing conditions are no longer in KONV.** Conditions of a document are stored in PRCD_ELEMENTS. KONV is still in the ABAP Dictionary, because declarations use it, so a SELECT on it is not an obvious error. The conversion moves the old rows and leaves an empty table: the SELECT finds nothing, for old documents and for new ones.

*Left alone:* Types and structures based on KONV, internal tables of that name, and the condition master (KONH, KONP).

*Patch:* Reads the compatibility view V_KONV, which shows the rows of PRCD_ELEMENTS in the format of KONV. PRCD_ELEMENTS itself is not a drop-in replacement: fields are longer, and amounts may have more decimal places. Only for a SELECT that names its fields.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 39.10 Data Model Changes in SD Pricing, p. 998](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=998)
- SAP Learning: [Identifying Data Model Simplifications in SAP S/4HANA, SAP Learning](https://learning.sap.com/courses/functions-innovations-in-sap-s-4hana-sales/identifying-data-model-simplifications-in-sap-s-4hana_fd1c3867-7016-40f1-9e98-3d44a5e81f25)
- SAP documentation: [RUN_RENAME_KONV_AVOID_CONVERS phase, SAP Support Content (log of a conversion: KONV renamed, empty table created)](https://help.sap.com/docs/SUPPORT_CONTENT/sl/3362917286.html)
- SAP Community post: [CDS View V_KONV in SAP S/4HANA On-Premise, SAP S/4HANA Customer Care and RIG](https://groups.community.sap.com/t5/enterprise-resource-planning-blogs-by-sap/cds-view-quot-v-konv-quot-in-sap-s-4hana-on-premise/bc-p/13444722)

## konv-write

**Changes to KONV reach nobody.** The application reads and writes conditions in PRCD_ELEMENTS, through an access class. A row changed in KONV stays there and has no influence on any document.

*Left alone:* Changes to internal tables, also if they are called KONV.

*Patch:* none, a person has to decide.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 39.10 Data Model Changes in SD Pricing, p. 998](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=998)
- SAP Learning: [Identifying Data Model Simplifications in SAP S/4HANA, SAP Learning](https://learning.sap.com/courses/functions-innovations-in-sap-s-4hana-sales/identifying-data-model-simplifications-in-sap-s-4hana_fd1c3867-7016-40f1-9e98-3d44a5e81f25)

## status-tables

**Document status is no longer in VBUK and VBUP.** The status fields are now part of the document tables: VBAK and VBAP, LIKP and LIPS, VBRK. After a conversion the old rows can still be in VBUK and VBUP, and new documents get none. A SELECT on them therefore looks right in a first test with old documents.

*Left alone:* Types based on VBUK and VBUP, and internal tables of that name.

*Patch:* Reads the document table instead, if the declaration of the document number shows which one it is (for example VBELN_VA or VBAK-VBELN) and only key and status fields are used.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 39.8 SD Simplified Data Models, p. 992](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=992)
- SAP Knowledge Base Article: [KBA 3563944, Entries in VBUK and VBUP still present after system conversion (preview)](https://userapps.support.sap.com/sap/support/knowledge/en/3563944)
- SAP Knowledge Base Article: [KBA 2901354, The goods movement status of sales order is not updated (preview)](https://userapps.support.sap.com/sap/support/knowledge/en/2901354)

## condition-vakey

**VAKEY and VADAT are gone from the condition headers.** The concatenated key VAKEY and the data part VADAT were removed from KONH, NACH, KOND3, KONDN, KONHM, J_3GPRLHD and WIND. A SELECT, a type or a field access that names them no longer passes the syntax check.

*Left alone:* Fields called VAKEY in structures of one's own, and KONH without these fields.

*Patch:* none, a person has to decide.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 39.10 Data Model Changes in SD Pricing, p. 998](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=998)

## material-number-length

**Material numbers cut at 18 characters.** The material number has 40 characters instead of 18 in every table. A variable with a fixed length of 18 or an offset access keeps the first 18 and drops the rest without a message. Numbers stay short until longer ones are switched on, so this can go unnoticed for years; SAP asks for the change either way.

*Left alone:* 18-character fields that hold something else, numeric fields (TYPE n), and longer ones.

*Patch:* Declares the variable with TYPE matnr, or removes the length from an assignment. Components of structures are left to a person.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 3.22 Material Number Field Length Extension, p. 164](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=164)
- SAP documentation: [Simplification List for SAP S/4HANA 2023, 3.22 Material Number Field Length Extension, restrictions, p. 170](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=170)

## material-document-write

**Writes to material documents and stock are lost.** Material documents are stored in MATDOC, and stock is added up from it. INSERT, UPDATE, MODIFY and DELETE on MKPF, MSEG or a stock table still run, on the old table, without any effect on what the application reads. The same is true of quantity and value fields in tables that also hold master data, such as MARD-LABST or MBEW-SALK3.

*Left alone:* Master data attributes in the same tables, for example the storage bin in MARD: they can still be written. A MODIFY or INSERT of whole rows of such a table is not reported, because the statement does not show which fields matter.

*Patch:* none, a person has to decide.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 27.5 Data Model in Inventory Management, code adjustments, p. 643](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=643)
- SAP documentation: [Simplification List for SAP S/4HANA 2023, 27.5 Data Model in Inventory Management, p. 636](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=636)
- SAP documentation: [Simplification List for SAP S/4HANA 2023, 27.7 Material Ledger Obligatory for Material Valuation, p. 648](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=648)

## material-document-read

**Reads of material documents and stock still work, at a price.** ABAP SQL redirects a SELECT on MKPF, MSEG or a stock table to a view that works out the old format from MATDOC. The result is the same as before and takes the database longer. SELECT SINGLE FOR UPDATE is not redirected and reads the old table.

*Left alone:* MARC, which is mostly read for its master data, and MATDOC itself.

*Patch:* none, a person has to decide.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 27.5 Data Model in Inventory Management, p. 636](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=636)
- SAP documentation: [Simplification List for SAP S/4HANA 2023, 27.5 Data Model in Inventory Management, code adjustments, p. 643](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=643)
- SAP documentation: [ABAP Keyword Documentation 7.58, DDIC - Replacement Objects](https://help.sap.com/doc/abapdocu_758_index_htm/7.58/en-US/abenddic_replacement_objects.htm)

## fi-index-write

**FI and CO index and totals tables cannot be written.** BSID, BSIS, KNC1, GLT0 and their relatives are now views of the same name, and an ABAP SQL write needs a table or a simple dictionary view, so the statement is expected to fail the syntax check. COEP, ANEP, FAGLFLEXA and others are still tables: ABAP SQL redirects reads to a view, a write goes to the old table, with a syntax warning, and nobody reads it there.

*Left alone:* Reads. They work as before in both cases.

*Patch:* none, a person has to decide.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 8.2 Data Model Changes in FIN, p. 240](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=240)
- SAP documentation: [Simplification List for SAP S/4HANA 2023, 8.2 Data Model Changes in FIN, redirected tables, p. 241](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=241)
- SAP documentation: [ABAP Keyword Documentation 7.58, INSERT, UPDATE, MODIFY, DELETE, target](https://help.sap.com/doc/abapdocu_758_index_htm/7.58/en-US/abapiumd_target.htm)
- SAP documentation: [ABAP Keyword Documentation 7.58, DDIC - Replacement Objects](https://help.sap.com/doc/abapdocu_758_index_htm/7.58/en-US/abenddic_replacement_objects.htm)

## material-ledger-tables

**Former material ledger tables must not be used.** SAP says that these tables must no longer be accessed with SQL. For six of them, reads were redirected up to SAP S/4HANA 1809, and from 1909 on no access is allowed. The pages do not say what a leftover SELECT does. MLHD, MLIT, MLPP and MLCR are still filled for a few special processes, so on these it can look as if it worked.

*Left alone:* The access functions that SAP names, such as CKMS_PERIOD_READ_WITH_ITAB.

*Patch:* none, a person has to decide.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 18.2 Technical Changes in Material Ledger, p. 443](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=443)
- SAP documentation: [Simplification List for SAP S/4HANA 2023, 8.2 Data Model Changes in FIN, Material Ledger, p. 242](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=242)

## replaced-transactions

**Calls of transactions that were redirected, replaced or removed.** The transactions for customers and suppliers lead to transaction BP. The MB transactions for goods movements still exist, are not to be used by custom code and work with the old lock concept. Transactions of the former credit management are gone; about VKM1 and VKM4 the pages disagree, so these count as replaced. A call with a batch input table was recorded for other screens and cannot be expected to work.

*Left alone:* Transaction codes in other literals, for example in a message or a comparison with SY-TCODE. A code in a variable cannot be judged.

*Patch:* none, a person has to decide.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 3.19 Business Partner Approach, p. 155](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=155)
- SAP documentation: [Simplification List for SAP S/4HANA 2023, 27.6 Availability of Transactions in MM-IM, p. 645](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=645)
- SAP documentation: [Simplification List for SAP S/4HANA 2023, 18.1 Credit Management, p. 440](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=440)
- SAP Knowledge Base Article: [KBA 3048220, Credit overview and Credit master sheet menu options grayed out (preview; describes VKM1 and VKM4 on SAP S/4HANA)](https://userapps.support.sap.com/sap/support/knowledge/en/3048220)

## implicit-order

**Code that counts on an order nobody asked for.** Without ORDER BY the order of a result is undefined. On other databases, and with pool and cluster tables above all, rows often arrived in the order of the key, and code came to rely on it. On SAP HANA they need not. A binary search then misses rows that are there, duplicates stay, and the first row is another one.

*Left alone:* Results that are sorted afterwards, sorted and hashed tables, and loops that work in any order. A table that is filled in one method and searched in another is not followed.

*Patch:* Adds a SORT after the SELECT: by the search key, then by the other columns, so that it is also settled which of several rows with the same key comes first. Only if the statement names its columns and one order serves every use of the table.

- SAP documentation: [ABAP Keyword Documentation 7.58, SELECT, ORDER BY](https://help.sap.com/doc/abapdocu_758_index_htm/7.58/en-US/abaporderby_clause.htm)
- SAP documentation: [ABAP Test Cockpit and Code Inspector in Context of HANA Migration, SAP Help Portal](https://help.sap.com/docs/ABAP_PLATFORM_NEW/a24970c68fcf4770a64bf9a78e3719e2/2b99ce231e7e45e6a365608d63424336.html)
- SAP documentation: [ABAP Keyword Documentation 7.58, DELETE itab, duplicates](https://help.sap.com/doc/abapdocu_758_index_htm/7.58/en-US/abapdelete_duplicates.htm)

## native-sql

**Native SQL goes past everything ABAP SQL does for you.** Native SQL, whether between EXEC SQL and ENDEXEC or through the ADBC classes, was written for one database and has to be checked against SAP HANA. It also bypasses the redirection of moved tables: a native read of MSEG runs on the old table and finds nothing new.

*Left alone:* ABAP SQL.

*Patch:* none, a person has to decide.

- SAP documentation: [ABAP Test Cockpit and Code Inspector in Context of HANA Migration, SAP Help Portal](https://help.sap.com/docs/ABAP_PLATFORM_NEW/a24970c68fcf4770a64bf9a78e3719e2/2b99ce231e7e45e6a365608d63424336.html)
- SAP documentation: [ABAP Keyword Documentation 7.58, Native SQL](https://help.sap.com/doc/abapdocu_758_index_htm/7.58/en-US/abennative_sql.htm)
- SAP documentation: [ABAP Keyword Documentation 7.58, DDIC - Replacement Objects](https://help.sap.com/doc/abapdocu_758_index_htm/7.58/en-US/abenddic_replacement_objects.htm)

## view-not-redirected

**Own views and database procedures on moved tables.** The redirection to the new data works in ABAP SQL only. A CDS view, a DDIC database view or an AMDP method is executed by the database, reads the old table, and returns nothing for new documents. The syntax check does not object.

*Left alone:* Projection and maintenance views, which are read through ABAP SQL, and associations that a view only offers.

*Patch:* none, a person has to decide.

- SAP documentation: [ABAP Keyword Documentation 7.58, DDIC - Replacement Objects](https://help.sap.com/doc/abapdocu_758_index_htm/7.58/en-US/abenddic_replacement_objects.htm)
- SAP documentation: [Simplification List for SAP S/4HANA 2023, 27.5 Data Model in Inventory Management, customer views, p. 643](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=643)

## pool-cluster-container

**Table pools and clusters no longer exist.** From SAP S/4HANA 1809 on there are no table pools and table clusters. Containers such as RFBLG, CDCLS or ATAB are gone, and so are the repository tables that describe them (DD06L and others). Code that names one gets a syntax error.

*Left alone:* The logical tables, for example BSEG or CDPOS. They are transparent tables now and are read as before.

*Patch:* none, a person has to decide.

- SAP documentation: [Simplification List for SAP S/4HANA 2023, 2.17 End of Support for Pool Tables, p. 47](https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf#page=47)

## database-hints

**Hints for another database do nothing.** A hint after %_HINTS is meant for the database named with it. On SAP HANA, hints for Oracle, DB2 and others are ignored.

*Left alone:* Hints for HDB, that is SAP HANA.

*Patch:* Removes the hints for other databases and keeps those for HDB.

- SAP documentation: [ABAP Keyword Documentation 7.58, ABAP SQL - Database Hints](https://help.sap.com/doc/abapdocu_758_index_htm/7.58/en-US/abenabap_sql_db_hints.htm)
- SAP documentation: [ABAP Test Cockpit and Code Inspector in Context of HANA Migration, SAP Help Portal](https://help.sap.com/docs/ABAP_PLATFORM_NEW/a24970c68fcf4770a64bf9a78e3719e2/2b99ce231e7e45e6a365608d63424336.html)
