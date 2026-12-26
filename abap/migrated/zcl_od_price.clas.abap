CLASS zcl_od_price DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES: BEGIN OF ty_condition,
             kposn TYPE konv-kposn,
             kschl TYPE konv-kschl,
             kwert TYPE konv-kwert,
           END OF ty_condition.
    TYPES tt_condition TYPE STANDARD TABLE OF ty_condition WITH DEFAULT KEY.

    "! Sum of all conditions of a sales order
    METHODS net_value
      IMPORTING iv_vbeln        TYPE vbeln_va
      RETURNING VALUE(rv_value) TYPE konv-kwert.

    "! Value of one condition type of an item
    METHODS item_condition
      IMPORTING iv_vbeln        TYPE vbeln_va
                iv_posnr        TYPE vbap-posnr
                iv_kschl        TYPE konv-kschl
      RETURNING VALUE(rv_value) TYPE konv-kwert.
ENDCLASS.



CLASS zcl_od_price IMPLEMENTATION.
  METHOD net_value.
    DATA lt_condition TYPE tt_condition.
    DATA ls_condition TYPE ty_condition.

    SELECT v_konv~kposn v_konv~kschl v_konv~kwert
      FROM vbak INNER JOIN v_konv ON v_konv~knumv = vbak~knumv
      INTO TABLE lt_condition
      WHERE vbak~vbeln = iv_vbeln.

    LOOP AT lt_condition INTO ls_condition.
      rv_value = rv_value + ls_condition-kwert.
    ENDLOOP.
  ENDMETHOD.


  METHOD item_condition.
    DATA lv_knumv TYPE vbak-knumv.
    DATA lt_condition TYPE tt_condition.
    DATA ls_condition TYPE ty_condition.

    SELECT SINGLE knumv FROM vbak INTO lv_knumv WHERE vbeln = iv_vbeln.
    IF sy-subrc <> 0.
      RETURN.
    ENDIF.

    SELECT kposn kschl kwert FROM v_konv
      INTO TABLE lt_condition
      WHERE knumv = lv_knumv.
    SORT lt_condition BY kposn kschl kwert.

    " The first condition of the item, then on until the next item begins
    READ TABLE lt_condition TRANSPORTING NO FIELDS
      WITH KEY kposn = iv_posnr BINARY SEARCH.
    IF sy-subrc <> 0.
      RETURN.
    ENDIF.
    LOOP AT lt_condition INTO ls_condition FROM sy-tabix.
      IF ls_condition-kposn <> iv_posnr.
        EXIT.
      ENDIF.
      IF ls_condition-kschl = iv_kschl.
        rv_value = rv_value + ls_condition-kwert.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.
