CLASS ltcl_price DEFINITION FINAL FOR TESTING
  DURATION SHORT
  RISK LEVEL HARMLESS.

  PRIVATE SECTION.
    CONSTANTS c_order TYPE vbeln_va VALUE '0000004711'.
    DATA mo_cut TYPE REF TO zcl_od_price.

    METHODS setup.
    METHODS net_value_adds_all_items FOR TESTING.
    METHODS condition_of_first_item FOR TESTING.
    METHODS condition_of_last_item FOR TESTING.
    METHODS unknown_order_has_no_value FOR TESTING.
ENDCLASS.


CLASS ltcl_price IMPLEMENTATION.
  METHOD setup.
    zcl_od_fixture=>clear( ).
    zcl_od_fixture=>add_order( iv_vbeln = c_order iv_kunnr = '0000100001' iv_gbstk = 'A' ).
    zcl_od_fixture=>add_condition( iv_vbeln = c_order iv_posnr = '000010' iv_kschl = 'PR00' iv_kwert = '100.00' ).
    zcl_od_fixture=>add_condition( iv_vbeln = c_order iv_posnr = '000010' iv_kschl = 'ZDIS' iv_kwert = '-10.00' ).
    zcl_od_fixture=>add_condition( iv_vbeln = c_order iv_posnr = '000020' iv_kschl = 'PR00' iv_kwert = '250.50' ).
    zcl_od_fixture=>add_condition( iv_vbeln = c_order iv_posnr = '000030' iv_kschl = 'PR00' iv_kwert = '40.00' ).
    zcl_od_fixture=>add_condition( iv_vbeln = c_order iv_posnr = '000040' iv_kschl = 'PR00' iv_kwert = '9.50' ).
    CREATE OBJECT mo_cut.
  ENDMETHOD.

  METHOD net_value_adds_all_items.
    cl_abap_unit_assert=>assert_equals( act = mo_cut->net_value( c_order ) exp = '390.00' ).
  ENDMETHOD.

  METHOD condition_of_first_item.
    cl_abap_unit_assert=>assert_equals(
      act = mo_cut->item_condition( iv_vbeln = c_order iv_posnr = '000010' iv_kschl = 'ZDIS' )
      exp = '-10.00' ).
  ENDMETHOD.

  METHOD condition_of_last_item.
    cl_abap_unit_assert=>assert_equals(
      act = mo_cut->item_condition( iv_vbeln = c_order iv_posnr = '000040' iv_kschl = 'PR00' )
      exp = '9.50' ).
  ENDMETHOD.

  METHOD unknown_order_has_no_value.
    cl_abap_unit_assert=>assert_initial( mo_cut->net_value( '0000000001' ) ).
  ENDMETHOD.
ENDCLASS.
