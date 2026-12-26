CLASS zh21_latest_price DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS last_document IMPORTING iv_matnr TYPE matnr RETURNING VALUE(rv_ebeln) TYPE ekpo-ebeln.
    METHODS first_sorted IMPORTING iv_matnr TYPE matnr RETURNING VALUE(rv_ebeln) TYPE ekpo-ebeln.
    METHODS by_vendor.
    METHODS exists IMPORTING iv_matnr TYPE matnr RETURNING VALUE(rv_yes) TYPE abap_bool.
    METHODS split_read.
  PRIVATE SECTION.
    DATA mt_ekpo TYPE STANDARD TABLE OF ekpo.
    METHODS fill.
ENDCLASS.
CLASS zh21_latest_price IMPLEMENTATION.
  METHOD last_document.
    SELECT ebeln, aedat FROM ekpo WHERE matnr = @iv_matnr INTO TABLE @DATA(lt_ekpo).   "@ implicit-order wrong-result
    IF lines( lt_ekpo ) > 0.
      rv_ebeln = lt_ekpo[ 1 ]-ebeln.
    ENDIF.
  ENDMETHOD.
  METHOD first_sorted.
    SELECT ebeln, aedat FROM ekpo WHERE matnr = @iv_matnr ORDER BY aedat DESCENDING INTO TABLE @DATA(lt_ekpo).
    READ TABLE lt_ekpo INDEX 1 INTO DATA(ls_ekpo).
    rv_ebeln = ls_ekpo-ebeln.
  ENDMETHOD.
  METHOD by_vendor.
    DATA lt_ekko TYPE STANDARD TABLE OF ekko.
    SELECT * FROM ekko INTO TABLE lt_ekko WHERE bukrs = '1000'.   "@ implicit-order wrong-result
    LOOP AT lt_ekko ASSIGNING FIELD-SYMBOL(<ekko>).
      AT END OF lifnr.
        WRITE / <ekko>-lifnr.
      ENDAT.
    ENDLOOP.
  ENDMETHOD.
  METHOD exists.
    SELECT ebeln FROM ekpo WHERE matnr = @iv_matnr INTO TABLE @DATA(lt_hits) UP TO 1 ROWS.
    rv_yes = xsdbool( lt_hits IS NOT INITIAL ).
  ENDMETHOD.
  METHOD fill.
    SELECT * FROM ekpo INTO TABLE mt_ekpo WHERE loekz = space.   "@ implicit-order wrong-result
  ENDMETHOD.
  METHOD split_read.
    fill( ).
    READ TABLE mt_ekpo WITH KEY ebeln = '1' ebelp = '00010' BINARY SEARCH TRANSPORTING NO FIELDS.
  ENDMETHOD.
ENDCLASS.
