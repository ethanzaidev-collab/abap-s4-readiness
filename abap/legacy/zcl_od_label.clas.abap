CLASS zcl_od_label DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    "! Text of a pallet label: plant and material
    METHODS text
      IMPORTING iv_matnr       TYPE matnr
                iv_werks       TYPE mseg-werks
      RETURNING VALUE(rv_text) TYPE string.

    "! Content of the bar code
    METHODS bar_code
      IMPORTING iv_matnr       TYPE matnr
      RETURNING VALUE(rv_code) TYPE matnr.
ENDCLASS.



CLASS zcl_od_label IMPLEMENTATION.
  METHOD text.
    DATA lv_material TYPE c LENGTH 18.

    lv_material = iv_matnr.
    CONCATENATE iv_werks lv_material INTO rv_text SEPARATED BY '/'.
  ENDMETHOD.


  METHOD bar_code.
    rv_code = iv_matnr(18).
  ENDMETHOD.
ENDCLASS.
