CLASS ltcl_receipt DEFINITION FINAL FOR TESTING
  DURATION SHORT
  RISK LEVEL HARMLESS.

  PRIVATE SECTION.
    DATA mo_cut TYPE REF TO zcl_od_receipt.

    METHODS setup.
    METHODS reversal_is_subtracted FOR TESTING.
    METHODS period_is_respected FOR TESTING.
    METHODS each_document_once FOR TESTING.
    METHODS first_receipt_is_earliest FOR TESTING.
    METHODS items_are_counted FOR TESTING.
ENDCLASS.


CLASS ltcl_receipt IMPLEMENTATION.
  METHOD setup.
    zcl_od_fixture=>clear( ).
    zcl_od_fixture=>add_receipt( iv_mblnr = '5000000001' iv_zeile = '0001' iv_matnr = 'PUMP' iv_menge = '100' iv_budat = '20250110' ).
    zcl_od_fixture=>add_receipt( iv_mblnr = '5000000001' iv_zeile = '0002' iv_matnr = 'VALVE' iv_menge = '20' iv_budat = '20250110' ).
    zcl_od_fixture=>add_receipt( iv_mblnr = '5000000002' iv_zeile = '0001' iv_matnr = 'PUMP' iv_menge = '30' iv_budat = '20250212'
                                 iv_bwart = '102' iv_shkzg = 'H' ).
    zcl_od_fixture=>add_receipt( iv_mblnr = '5000000003' iv_zeile = '0001' iv_matnr = 'PUMP' iv_menge = '5' iv_budat = '20250303' ).
    zcl_od_fixture=>add_receipt( iv_mblnr = '5000000003' iv_zeile = '0002' iv_matnr = 'VALVE' iv_menge = '8' iv_budat = '20250303' ).
    CREATE OBJECT mo_cut.
  ENDMETHOD.

  METHOD reversal_is_subtracted.
    cl_abap_unit_assert=>assert_equals(
      act = mo_cut->received( iv_matnr = 'PUMP' iv_werks = '1000' iv_from = '20250101' iv_to = '20251231' )
      exp = '75' ).
  ENDMETHOD.

  METHOD period_is_respected.
    cl_abap_unit_assert=>assert_equals(
      act = mo_cut->received( iv_matnr = 'PUMP' iv_werks = '1000' iv_from = '20250301' iv_to = '20250331' )
      exp = '5' ).
  ENDMETHOD.

  METHOD each_document_once.
    cl_abap_unit_assert=>assert_equals( act = lines( mo_cut->documents( '1000' ) ) exp = 2 ).
  ENDMETHOD.

  METHOD first_receipt_is_earliest.
    cl_abap_unit_assert=>assert_equals( act = mo_cut->first_receipt( 'PUMP' ) exp = '20250110' ).
  ENDMETHOD.

  METHOD items_are_counted.
    cl_abap_unit_assert=>assert_equals( act = mo_cut->item_count( iv_mblnr = '5000000001' iv_mjahr = '2025' ) exp = 2 ).
  ENDMETHOD.
ENDCLASS.
