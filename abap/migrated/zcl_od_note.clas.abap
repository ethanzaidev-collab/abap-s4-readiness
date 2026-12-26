CLASS zcl_od_note DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    "! Puts a remark on an item of a material document
    METHODS write
      IMPORTING iv_mblnr TYPE mseg-mblnr
                iv_mjahr TYPE mseg-mjahr
                iv_zeile TYPE mseg-zeile
                iv_text  TYPE mseg-sgtxt.

    "! The remark, or the text the item was posted with
    METHODS read
      IMPORTING iv_mblnr       TYPE mseg-mblnr
                iv_mjahr       TYPE mseg-mjahr
                iv_zeile       TYPE mseg-zeile
      RETURNING VALUE(rv_text) TYPE mseg-sgtxt.
ENDCLASS.



CLASS zcl_od_note IMPLEMENTATION.
  METHOD write.
    " A posted document stays as it is. The remark has a table of its own.
    DATA ls_note TYPE zod_note.

    ls_note-mblnr = iv_mblnr.
    ls_note-mjahr = iv_mjahr.
    ls_note-zeile = iv_zeile.
    ls_note-text = iv_text.
    MODIFY zod_note FROM ls_note.
  ENDMETHOD.


  METHOD read.
    SELECT SINGLE text FROM zod_note INTO rv_text
      WHERE mblnr = iv_mblnr AND mjahr = iv_mjahr AND zeile = iv_zeile.
    IF sy-subrc = 0.
      RETURN.
    ENDIF.
    SELECT SINGLE sgtxt FROM mseg INTO rv_text
      WHERE mblnr = iv_mblnr AND mjahr = iv_mjahr AND zeile = iv_zeile.
  ENDMETHOD.
ENDCLASS.
