CLASS zh05_open_orders DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_open,
             vbeln TYPE vbak-vbeln,
             gbstk TYPE vbuk-gbstk,
             lfstk TYPE vbuk-lfstk,
           END OF ty_open.
    DATA mt_open TYPE STANDARD TABLE OF ty_open.
    METHODS read_status.
    METHODS block IMPORTING iv_vbeln TYPE vbak-vbeln.
    METHODS items IMPORTING is_vbap TYPE vbap.
    METHODS local_copy.
ENDCLASS.
CLASS zh05_open_orders IMPLEMENTATION.
  METHOD read_status.
    SELECT vbeln, gbstk, lfstk   "@ status-tables wrong-result
      FROM vbuk
      WHERE gbstk IN ( 'A', 'B' )
      INTO TABLE @mt_open.
  ENDMETHOD.
  METHOD block.
    DATA ls_vbuk TYPE vbuk.
    SELECT SINGLE * FROM vbuk INTO ls_vbuk WHERE vbeln = iv_vbeln.   "@ status-tables wrong-result
    ls_vbuk-cmgst = 'B'.
    MODIFY vbuk FROM ls_vbuk.   "@ status-tables no-effect
  ENDMETHOD.
  METHOD items.
    SELECT SINGLE lfsta FROM vbup INTO @DATA(lv_lfsta)   "@ status-tables wrong-result
      WHERE vbeln = @is_vbap-vbeln AND posnr = @is_vbap-posnr.
    IF lv_lfsta = 'C'.
      RETURN.
    ENDIF.
  ENDMETHOD.
  METHOD local_copy.
    DATA vbup TYPE STANDARD TABLE OF vbup.
    DATA ls_vbup TYPE vbup.
    APPEND ls_vbup TO vbup.
    READ TABLE vbup INTO ls_vbup INDEX 1.
    DELETE vbup WHERE gbsta = 'C'.
    LOOP AT vbup INTO ls_vbup.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.
