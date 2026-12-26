CLASS zcl_od_receipt DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES tt_mblnr TYPE STANDARD TABLE OF mseg-mblnr WITH DEFAULT KEY.

    "! Quantity received for purchase orders in a period, without what was reversed
    METHODS received
      IMPORTING iv_matnr        TYPE matnr
                iv_werks        TYPE mseg-werks
                iv_from         TYPE mkpf-budat
                iv_to           TYPE mkpf-budat
      RETURNING VALUE(rv_menge) TYPE mseg-menge.

    "! Every material document with a receipt at a plant, once
    METHODS documents
      IMPORTING iv_werks        TYPE mseg-werks
      RETURNING VALUE(rt_mblnr) TYPE tt_mblnr.

    "! Day of the first receipt of a material
    METHODS first_receipt
      IMPORTING iv_matnr        TYPE matnr
      RETURNING VALUE(rv_budat) TYPE mkpf-budat.

    "! Number of items of a material document
    METHODS item_count
      IMPORTING iv_mblnr        TYPE mseg-mblnr
                iv_mjahr        TYPE mseg-mjahr
      RETURNING VALUE(rv_count) TYPE i.
ENDCLASS.



CLASS zcl_od_receipt IMPLEMENTATION.
  METHOD received.
    TYPES: BEGIN OF ty_move,
             shkzg TYPE mseg-shkzg,
             menge TYPE mseg-menge,
           END OF ty_move.
    DATA lt_move TYPE STANDARD TABLE OF ty_move.
    DATA ls_move TYPE ty_move.

    SELECT s~shkzg s~menge
      FROM mkpf AS k INNER JOIN mseg AS s ON s~mblnr = k~mblnr AND s~mjahr = k~mjahr
      INTO TABLE lt_move
      WHERE k~budat BETWEEN iv_from AND iv_to
        AND s~matnr = iv_matnr
        AND s~werks = iv_werks
        AND s~bwart IN ('101', '102').

    LOOP AT lt_move INTO ls_move.
      IF ls_move-shkzg = 'S'.
        rv_menge = rv_menge + ls_move-menge.
      ELSE.
        rv_menge = rv_menge - ls_move-menge.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.


  METHOD documents.
    SELECT mblnr FROM mseg INTO TABLE rt_mblnr
      WHERE werks = iv_werks AND bwart = '101'.
    DELETE ADJACENT DUPLICATES FROM rt_mblnr.
  ENDMETHOD.


  METHOD first_receipt.
    DATA lt_budat TYPE STANDARD TABLE OF mkpf-budat.

    SELECT k~budat
      FROM mkpf AS k INNER JOIN mseg AS s ON s~mblnr = k~mblnr AND s~mjahr = k~mjahr
      INTO TABLE lt_budat
      WHERE s~matnr = iv_matnr AND s~bwart = '101'.
    READ TABLE lt_budat INTO rv_budat INDEX 1.
  ENDMETHOD.


  METHOD item_count.
    SELECT COUNT( * ) FROM zod_receipt_view INTO rv_count
      WHERE mblnr = iv_mblnr AND mjahr = iv_mjahr.
  ENDMETHOD.
ENDCLASS.
