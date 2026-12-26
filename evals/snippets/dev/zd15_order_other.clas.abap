CLASS zd15_order_other DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS customers.
    METHODS latest.
    METHODS totals.
    METHODS plain.
ENDCLASS.
CLASS zd15_order_other IMPLEMENTATION.
  METHOD customers.
    DATA lt_kunnr TYPE STANDARD TABLE OF vbak-kunnr WITH DEFAULT KEY.
    SELECT kunnr FROM vbak INTO TABLE lt_kunnr WHERE erdat = sy-datum.   "@ implicit-order wrong-result
    DELETE ADJACENT DUPLICATES FROM lt_kunnr.
  ENDMETHOD.
  METHOD latest.
    SELECT vbeln, erdat FROM vbak INTO TABLE @DATA(lt_head) WHERE kunnr = '1'.   "@ implicit-order wrong-result
    READ TABLE lt_head INTO DATA(ls_head) INDEX 1.
    IF lt_head IS INITIAL.
      RETURN.
    ENDIF.
  ENDMETHOD.
  METHOD totals.
    DATA lt_item TYPE STANDARD TABLE OF vbap.
    DATA ls_item TYPE vbap.
    SELECT * FROM vbap INTO TABLE lt_item WHERE erdat = sy-datum.   "@ implicit-order wrong-result
    LOOP AT lt_item INTO ls_item.
      AT NEW vbeln.
        CLEAR gv_total.
      ENDAT.
      gv_total = gv_total + ls_item-netwr.
    ENDLOOP.
  ENDMETHOD.
  METHOD plain.
    DATA lt_item TYPE STANDARD TABLE OF vbap.
    DATA ls_item TYPE vbap.
    SELECT * FROM vbap INTO TABLE lt_item WHERE erdat = sy-datum.
    LOOP AT lt_item INTO ls_item.
      gv_total = gv_total + ls_item-netwr.
    ENDLOOP.
    READ TABLE lt_item INTO ls_item WITH KEY vbeln = '1'.
  ENDMETHOD.
ENDCLASS.
