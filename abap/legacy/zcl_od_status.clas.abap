CLASS zcl_od_status DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES tt_vbeln TYPE STANDARD TABLE OF vbak-vbeln WITH DEFAULT KEY.
    TYPES tt_posnr TYPE STANDARD TABLE OF vbap-posnr WITH DEFAULT KEY.

    "! True if everything about the order is done
    METHODS is_completed
      IMPORTING iv_vbeln            TYPE vbeln_va
      RETURNING VALUE(rv_completed) TYPE abap_bool.

    "! Items that are not fully delivered
    METHODS open_items
      IMPORTING iv_vbeln        TYPE vbeln_va
      RETURNING VALUE(rt_posnr) TYPE tt_posnr.

    "! Orders of a customer that are not completed
    METHODS open_orders
      IMPORTING iv_kunnr        TYPE vbak-kunnr
      RETURNING VALUE(rt_vbeln) TYPE tt_vbeln.
ENDCLASS.



CLASS zcl_od_status IMPLEMENTATION.
  METHOD is_completed.
    DATA lv_gbstk TYPE vbuk-gbstk.

    SELECT SINGLE gbstk FROM vbuk INTO lv_gbstk WHERE vbeln = iv_vbeln.
    IF sy-subrc = 0 AND lv_gbstk = 'C'.
      rv_completed = abap_true.
    ENDIF.
  ENDMETHOD.


  METHOD open_items.
    SELECT posnr FROM vbup INTO TABLE rt_posnr
      WHERE vbeln = iv_vbeln AND lfsta <> 'C'.
    SORT rt_posnr.
  ENDMETHOD.


  METHOD open_orders.
    SELECT vbak~vbeln
      FROM vbak INNER JOIN vbuk ON vbuk~vbeln = vbak~vbeln
      INTO TABLE rt_vbeln
      WHERE vbak~kunnr = iv_kunnr AND vbuk~gbstk <> 'C'.
    SORT rt_vbeln.
  ENDMETHOD.
ENDCLASS.
