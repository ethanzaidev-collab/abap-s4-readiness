CLASS zh10_material_key DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    CONSTANTS gc_len TYPE i VALUE 18.
    METHODS from_order IMPORTING iv_vbeln TYPE vbap-vbeln.
    METHODS pad IMPORTING iv_matnr TYPE matnr RETURNING VALUE(rv_matnr) TYPE matnr.
    METHODS to_external IMPORTING iv_material TYPE mara-matnr EXPORTING ev_text TYPE string.
    METHODS vendor_part IMPORTING iv_idnlf TYPE eina-idnlf.
ENDCLASS.
CLASS zh10_material_key IMPLEMENTATION.
  METHOD from_order.
    TYPES: BEGIN OF ty_row, matnr TYPE c LENGTH 18, menge TYPE vbap-kwmeng, END OF ty_row.   "@ material-number-length wrong-result
    DATA lt_row TYPE STANDARD TABLE OF ty_row.
    SELECT matnr, kwmeng FROM vbap WHERE vbeln = @iv_vbeln INTO TABLE @lt_row.
  ENDMETHOD.
  METHOD pad.
    DATA lv_num TYPE n LENGTH 18.
    lv_num = iv_matnr.
    rv_matnr = lv_num.
  ENDMETHOD.
  METHOD to_external.
    DATA(lv_cut) = iv_material+0(18).   "@ material-number-length wrong-result
    ev_text = |Material { iv_material ALPHA = OUT }|.
  ENDMETHOD.
  METHOD vendor_part.
    DATA lv_part TYPE c LENGTH 18.
    lv_part = iv_idnlf.
  ENDMETHOD.
ENDCLASS.
