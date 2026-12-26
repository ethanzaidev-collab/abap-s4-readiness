CLASS ltcl_note DEFINITION FINAL FOR TESTING
  DURATION SHORT
  RISK LEVEL HARMLESS.

  PRIVATE SECTION.
    DATA mo_cut TYPE REF TO zcl_od_note.

    METHODS setup.
    METHODS posted_text_is_shown FOR TESTING.
    METHODS remark_replaces_text FOR TESTING.
    METHODS other_item_keeps_text FOR TESTING.
ENDCLASS.


CLASS ltcl_note IMPLEMENTATION.
  METHOD setup.
    " Each test has a document of its own, so that no remark is left over for the next one
    zcl_od_fixture=>clear( ).
    zcl_od_fixture=>add_receipt( iv_mblnr = '5000000001' iv_zeile = '0001' iv_matnr = 'PUMP' iv_menge = '1' iv_budat = '20250110' iv_sgtxt = 'as posted' ).
    zcl_od_fixture=>add_receipt( iv_mblnr = '5000000002' iv_zeile = '0001' iv_matnr = 'PUMP' iv_menge = '1' iv_budat = '20250110' iv_sgtxt = 'as posted' ).
    zcl_od_fixture=>add_receipt( iv_mblnr = '5000000003' iv_zeile = '0001' iv_matnr = 'PUMP' iv_menge = '1' iv_budat = '20250110' iv_sgtxt = 'as posted' ).
    zcl_od_fixture=>add_receipt( iv_mblnr = '5000000003' iv_zeile = '0002' iv_matnr = 'PUMP' iv_menge = '1' iv_budat = '20250110' iv_sgtxt = 'as posted' ).
    CREATE OBJECT mo_cut.
  ENDMETHOD.

  METHOD posted_text_is_shown.
    cl_abap_unit_assert=>assert_equals(
      act = mo_cut->read( iv_mblnr = '5000000001' iv_mjahr = '2025' iv_zeile = '0001' )
      exp = 'as posted' ).
  ENDMETHOD.

  METHOD remark_replaces_text.
    mo_cut->write( iv_mblnr = '5000000002' iv_mjahr = '2025' iv_zeile = '0001' iv_text = 'box damaged' ).
    cl_abap_unit_assert=>assert_equals(
      act = mo_cut->read( iv_mblnr = '5000000002' iv_mjahr = '2025' iv_zeile = '0001' )
      exp = 'box damaged' ).
  ENDMETHOD.

  METHOD other_item_keeps_text.
    mo_cut->write( iv_mblnr = '5000000003' iv_mjahr = '2025' iv_zeile = '0001' iv_text = 'box damaged' ).
    cl_abap_unit_assert=>assert_equals(
      act = mo_cut->read( iv_mblnr = '5000000003' iv_mjahr = '2025' iv_zeile = '0002' )
      exp = 'as posted' ).
  ENDMETHOD.
ENDCLASS.
