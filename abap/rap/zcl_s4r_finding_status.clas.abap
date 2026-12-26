"! What may happen to a finding, and when. No database, no framework.
CLASS zcl_s4r_finding_status DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES ty_status TYPE c LENGTH 1.
    TYPES ty_action TYPE c LENGTH 10.

    CONSTANTS:
      BEGIN OF c_status,
        open     TYPE ty_status VALUE 'O',
        in_work  TYPE ty_status VALUE 'W',
        resolved TYPE ty_status VALUE 'R',
        accepted TYPE ty_status VALUE 'A',
      END OF c_status.
    CONSTANTS:
      BEGIN OF c_action,
        start   TYPE ty_action VALUE 'START',
        resolve TYPE ty_action VALUE 'RESOLVE',
        accept  TYPE ty_action VALUE 'ACCEPT',
        reopen  TYPE ty_action VALUE 'REOPEN',
      END OF c_action.

    "! An open finding can be started or accepted, one in work resolved or
    "! accepted, and a closed one can only be opened again.
    CLASS-METHODS is_allowed
      IMPORTING iv_status         TYPE ty_status
                iv_action         TYPE ty_action
      RETURNING VALUE(rv_allowed) TYPE abap_bool.

    "! A reason is more than a word or a row of dots
    CLASS-METHODS is_reason
      IMPORTING iv_text          TYPE string
      RETURNING VALUE(rv_reason) TYPE abap_bool.
ENDCLASS.



CLASS zcl_s4r_finding_status IMPLEMENTATION.
  METHOD is_allowed.
    rv_allowed = abap_false.
    CASE iv_action.
      WHEN c_action-start.
        IF iv_status = c_status-open.
          rv_allowed = abap_true.
        ENDIF.
      WHEN c_action-resolve.
        IF iv_status = c_status-in_work.
          rv_allowed = abap_true.
        ENDIF.
      WHEN c_action-accept.
        IF iv_status = c_status-open OR iv_status = c_status-in_work.
          rv_allowed = abap_true.
        ENDIF.
      WHEN c_action-reopen.
        IF iv_status = c_status-resolved OR iv_status = c_status-accepted.
          rv_allowed = abap_true.
        ENDIF.
    ENDCASE.
  ENDMETHOD.


  METHOD is_reason.
    DATA lt_word TYPE STANDARD TABLE OF string.
    DATA lv_word TYPE string.
    DATA lv_count TYPE i.

    SPLIT iv_text AT space INTO TABLE lt_word.
    LOOP AT lt_word INTO lv_word.
      IF strlen( lv_word ) >= 2 AND lv_word CA 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.
        lv_count = lv_count + 1.
      ENDIF.
    ENDLOOP.
    IF lv_count >= 3.
      rv_reason = abap_true.
    ENDIF.
  ENDMETHOD.
ENDCLASS.
