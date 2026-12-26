CLASS ltcl_status DEFINITION FINAL FOR TESTING
  DURATION SHORT
  RISK LEVEL HARMLESS.

  PRIVATE SECTION.
    CONSTANTS c_old_done TYPE vbeln_va VALUE '0000000100'.
    CONSTANTS c_new_done TYPE vbeln_va VALUE '0000009001'.
    CONSTANTS c_new_open TYPE vbeln_va VALUE '0000009002'.
    DATA mo_cut TYPE REF TO zcl_od_status.

    METHODS setup.
    METHODS old_order_is_completed FOR TESTING.
    METHODS new_order_is_completed FOR TESTING.
    METHODS open_order_is_not_completed FOR TESTING.
    METHODS open_items_of_new_order FOR TESTING.
    METHODS open_orders_of_customer FOR TESTING.
ENDCLASS.


CLASS ltcl_status IMPLEMENTATION.
  METHOD setup.
    zcl_od_fixture=>clear( ).
    " This one was there before the conversion, the other two came later
    zcl_od_fixture=>add_order( iv_vbeln = c_old_done iv_kunnr = '0000100001' iv_gbstk = 'C' iv_old = abap_true ).
    zcl_od_fixture=>add_order( iv_vbeln = c_new_done iv_kunnr = '0000100001' iv_gbstk = 'C' ).
    zcl_od_fixture=>add_order( iv_vbeln = c_new_open iv_kunnr = '0000100001' iv_gbstk = 'B' ).
    zcl_od_fixture=>add_item( iv_vbeln = c_new_open iv_posnr = '000010' iv_lfsta = 'C' ).
    zcl_od_fixture=>add_item( iv_vbeln = c_new_open iv_posnr = '000020' iv_lfsta = 'A' ).
    zcl_od_fixture=>add_item( iv_vbeln = c_new_open iv_posnr = '000030' iv_lfsta = 'B' ).
    CREATE OBJECT mo_cut.
  ENDMETHOD.

  METHOD old_order_is_completed.
    cl_abap_unit_assert=>assert_equals( act = mo_cut->is_completed( c_old_done ) exp = abap_true ).
  ENDMETHOD.

  METHOD new_order_is_completed.
    cl_abap_unit_assert=>assert_equals( act = mo_cut->is_completed( c_new_done ) exp = abap_true ).
  ENDMETHOD.

  METHOD open_order_is_not_completed.
    cl_abap_unit_assert=>assert_equals( act = mo_cut->is_completed( c_new_open ) exp = abap_false ).
  ENDMETHOD.

  METHOD open_items_of_new_order.
    DATA lt_posnr TYPE zcl_od_status=>tt_posnr.
    DATA lv_posnr LIKE LINE OF lt_posnr.

    lt_posnr = mo_cut->open_items( c_new_open ).
    cl_abap_unit_assert=>assert_equals( act = lines( lt_posnr ) exp = 2 ).
    READ TABLE lt_posnr INTO lv_posnr INDEX 1.
    cl_abap_unit_assert=>assert_equals( act = lv_posnr exp = '000020' ).
  ENDMETHOD.

  METHOD open_orders_of_customer.
    DATA lt_vbeln TYPE zcl_od_status=>tt_vbeln.
    DATA lv_vbeln LIKE LINE OF lt_vbeln.

    lt_vbeln = mo_cut->open_orders( '0000100001' ).
    cl_abap_unit_assert=>assert_equals( act = lines( lt_vbeln ) exp = 1 ).
    READ TABLE lt_vbeln INTO lv_vbeln INDEX 1.
    cl_abap_unit_assert=>assert_equals( act = lv_vbeln exp = c_new_open ).
  ENDMETHOD.
ENDCLASS.
