CLASS zd08_matnr_select DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS top_seller IMPORTING iv_vkorg TYPE vbak-vkorg.
    METHODS label IMPORTING iv_matnr TYPE mara-matnr RETURNING VALUE(rv_label) TYPE string.
ENDCLASS.
CLASS zd08_matnr_select IMPLEMENTATION.
  METHOD top_seller.
    DATA lv_item TYPE c LENGTH 18.   "@ material-number-length wrong-result
    DATA lv_text TYPE c LENGTH 18.
    SELECT SINGLE matnr FROM vbap INTO lv_item WHERE vbeln = '1'.
    SELECT SINGLE arktx FROM vbap INTO lv_text WHERE vbeln = '1'.
  ENDMETHOD.
  METHOD label.
    DATA lv_short TYPE char18.   "@ material-number-length wrong-result
    lv_short = iv_matnr.
    rv_label = |{ lv_short }|.
  ENDMETHOD.
ENDCLASS.
