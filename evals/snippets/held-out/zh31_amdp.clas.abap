CLASS zh31_amdp DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_amdp_marker_hdb.
    TYPES: BEGIN OF ty_row, matnr TYPE matnr, menge TYPE menge_d, END OF ty_row.
    TYPES tt_row TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    METHODS movements IMPORTING VALUE(iv_mandt) TYPE mandt EXPORTING VALUE(et_row) TYPE tt_row.
    METHODS orders IMPORTING VALUE(iv_mandt) TYPE mandt EXPORTING VALUE(et_row) TYPE tt_row.
ENDCLASS.
CLASS zh31_amdp IMPLEMENTATION.
  METHOD movements BY DATABASE PROCEDURE FOR HDB LANGUAGE SQLSCRIPT OPTIONS READ-ONLY USING mseg.   "@ view-not-redirected wrong-result
    et_row = SELECT matnr, SUM( menge ) AS menge FROM mseg WHERE mandt = :iv_mandt GROUP BY matnr;
  ENDMETHOD.
  METHOD orders BY DATABASE PROCEDURE FOR HDB LANGUAGE SQLSCRIPT OPTIONS READ-ONLY USING vbap.
    et_row = SELECT matnr, SUM( kwmeng ) AS menge FROM vbap WHERE mandt = :iv_mandt GROUP BY matnr;
  ENDMETHOD.
ENDCLASS.
