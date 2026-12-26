CLASS ltcl_status DEFINITION FINAL FOR TESTING
  DURATION SHORT
  RISK LEVEL HARMLESS.

  PRIVATE SECTION.
    METHODS every_step FOR TESTING.
    METHODS unknown_values_allow_nothing FOR TESTING.
    METHODS reason_needs_words FOR TESTING.
    METHODS check
      IMPORTING iv_status  TYPE zcl_s4r_finding_status=>ty_status
                iv_actions TYPE string.
ENDCLASS.


CLASS ltcl_status IMPLEMENTATION.
  METHOD check.
    " Compares all four actions with the ones that are expected to be possible
    DATA lt_action TYPE STANDARD TABLE OF zcl_s4r_finding_status=>ty_action.
    DATA lv_action LIKE LINE OF lt_action.
    DATA lv_actual TYPE string.

    APPEND zcl_s4r_finding_status=>c_action-start TO lt_action.
    APPEND zcl_s4r_finding_status=>c_action-resolve TO lt_action.
    APPEND zcl_s4r_finding_status=>c_action-accept TO lt_action.
    APPEND zcl_s4r_finding_status=>c_action-reopen TO lt_action.
    LOOP AT lt_action INTO lv_action.
      IF zcl_s4r_finding_status=>is_allowed( iv_status = iv_status iv_action = lv_action ) = abap_true.
        lv_actual = |{ lv_actual }{ lv_action } |.
      ENDIF.
    ENDLOOP.
    cl_abap_unit_assert=>assert_equals( act = condense( lv_actual ) exp = iv_actions ).
  ENDMETHOD.

  METHOD every_step.
    check( iv_status = zcl_s4r_finding_status=>c_status-open iv_actions = `START ACCEPT` ).
    check( iv_status = zcl_s4r_finding_status=>c_status-in_work iv_actions = `RESOLVE ACCEPT` ).
    check( iv_status = zcl_s4r_finding_status=>c_status-resolved iv_actions = `REOPEN` ).
    check( iv_status = zcl_s4r_finding_status=>c_status-accepted iv_actions = `REOPEN` ).
  ENDMETHOD.

  METHOD unknown_values_allow_nothing.
    check( iv_status = space iv_actions = `` ).
    check( iv_status = 'X' iv_actions = `` ).
    cl_abap_unit_assert=>assert_equals(
      act = zcl_s4r_finding_status=>is_allowed( iv_status = zcl_s4r_finding_status=>c_status-open iv_action = 'DELETE' )
      exp = abap_false ).
  ENDMETHOD.

  METHOD reason_needs_words.
    cl_abap_unit_assert=>assert_equals( act = zcl_s4r_finding_status=>is_reason( `Report is retired in March` ) exp = abap_true ).
    cl_abap_unit_assert=>assert_equals( act = zcl_s4r_finding_status=>is_reason( `` ) exp = abap_false ).
    cl_abap_unit_assert=>assert_equals( act = zcl_s4r_finding_status=>is_reason( `ok` ) exp = abap_false ).
    cl_abap_unit_assert=>assert_equals( act = zcl_s4r_finding_status=>is_reason( `. . . . .` ) exp = abap_false ).
  ENDMETHOD.
ENDCLASS.
