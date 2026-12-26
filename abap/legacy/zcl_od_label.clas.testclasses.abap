CLASS ltcl_label DEFINITION FINAL FOR TESTING
  DURATION SHORT
  RISK LEVEL HARMLESS.

  PRIVATE SECTION.
    DATA mo_cut TYPE REF TO zcl_od_label.
    DATA mv_matnr TYPE matnr.

    METHODS setup.
    METHODS label_shows_whole_number FOR TESTING.
    METHODS bar_code_holds_whole_number FOR TESTING.
ENDCLASS.


CLASS ltcl_label IMPLEMENTATION.
  METHOD setup.
    CREATE OBJECT mo_cut.
    " The longest number this system allows
    mv_matnr = zcl_od_fixture=>longest_material( ).
  ENDMETHOD.

  METHOD label_shows_whole_number.
    DATA lv_expected TYPE string.

    CONCATENATE '1000' mv_matnr INTO lv_expected SEPARATED BY '/'.
    cl_abap_unit_assert=>assert_equals( act = mo_cut->text( iv_matnr = mv_matnr iv_werks = '1000' ) exp = lv_expected ).
  ENDMETHOD.

  METHOD bar_code_holds_whole_number.
    cl_abap_unit_assert=>assert_equals( act = mo_cut->bar_code( mv_matnr ) exp = mv_matnr ).
  ENDMETHOD.
ENDCLASS.
