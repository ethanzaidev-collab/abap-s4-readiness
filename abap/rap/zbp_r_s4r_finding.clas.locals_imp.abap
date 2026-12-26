CLASS lhc_finding DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS get_instance_features FOR INSTANCE FEATURES
      IMPORTING keys REQUEST requested_features FOR finding RESULT result.
    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR finding RESULT result.

    METHODS startwork FOR MODIFY
      IMPORTING keys FOR ACTION finding~startwork RESULT result.
    METHODS resolve FOR MODIFY
      IMPORTING keys FOR ACTION finding~resolve RESULT result.
    METHODS acceptrisk FOR MODIFY
      IMPORTING keys FOR ACTION finding~acceptrisk RESULT result.
    METHODS reopen FOR MODIFY
      IMPORTING keys FOR ACTION finding~reopen RESULT result.

    METHODS setinitialstatus FOR DETERMINE ON MODIFY
      IMPORTING keys FOR finding~setinitialstatus.
    METHODS checkfingerprint FOR VALIDATE ON SAVE
      IMPORTING keys FOR finding~checkfingerprint.
ENDCLASS.


CLASS lhc_finding IMPLEMENTATION.
  METHOD get_instance_features.
    READ ENTITIES OF zr_s4r_finding IN LOCAL MODE
      ENTITY finding
        FIELDS ( status ) WITH CORRESPONDING #( keys )
      RESULT DATA(findings)
      FAILED failed.

    LOOP AT findings INTO DATA(finding).
      APPEND VALUE #(
          %tky               = finding-%tky
          %action-startwork  = COND #( WHEN zcl_s4r_finding_status=>is_allowed( iv_status = finding-status iv_action = zcl_s4r_finding_status=>c_action-start )
                                       THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
          %action-resolve    = COND #( WHEN zcl_s4r_finding_status=>is_allowed( iv_status = finding-status iv_action = zcl_s4r_finding_status=>c_action-resolve )
                                       THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
          %action-acceptrisk = COND #( WHEN zcl_s4r_finding_status=>is_allowed( iv_status = finding-status iv_action = zcl_s4r_finding_status=>c_action-accept )
                                       THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
          %action-reopen     = COND #( WHEN zcl_s4r_finding_status=>is_allowed( iv_status = finding-status iv_action = zcl_s4r_finding_status=>c_action-reopen )
                                       THEN if_abap_behv=>fc-o-enabled ELSE if_abap_behv=>fc-o-disabled )
        ) TO result.
    ENDLOOP.
  ENDMETHOD.


  METHOD get_global_authorizations.
    " Whoever may change development objects may work on the findings about them
    AUTHORITY-CHECK OBJECT 'S_DEVELOP'
      ID 'DEVCLASS' DUMMY
      ID 'OBJTYPE' DUMMY
      ID 'OBJNAME' DUMMY
      ID 'P_GROUP' DUMMY
      ID 'ACTVT' FIELD '02'.
    DATA(allowed) = COND #( WHEN sy-subrc = 0 THEN if_abap_behv=>auth-allowed ELSE if_abap_behv=>auth-unauthorized ).

    result-%create            = allowed.
    result-%update            = allowed.
    result-%delete            = allowed.
    result-%action-startwork  = allowed.
    result-%action-resolve    = allowed.
    result-%action-acceptrisk = allowed.
    result-%action-reopen     = allowed.
  ENDMETHOD.


  METHOD startwork.
    MODIFY ENTITIES OF zr_s4r_finding IN LOCAL MODE
      ENTITY finding
        UPDATE FIELDS ( status assignee )
        WITH VALUE #( FOR key IN keys ( %tky     = key-%tky
                                        status   = zcl_s4r_finding_status=>c_status-in_work
                                        assignee = sy-uname ) )
      FAILED failed
      REPORTED reported.

    READ ENTITIES OF zr_s4r_finding IN LOCAL MODE
      ENTITY finding
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(findings).
    result = VALUE #( FOR finding IN findings ( %tky = finding-%tky %param = finding ) ).
  ENDMETHOD.


  METHOD resolve.
    MODIFY ENTITIES OF zr_s4r_finding IN LOCAL MODE
      ENTITY finding
        UPDATE FIELDS ( status )
        WITH VALUE #( FOR key IN keys ( %tky = key-%tky status = zcl_s4r_finding_status=>c_status-resolved ) )
      FAILED failed
      REPORTED reported.

    READ ENTITIES OF zr_s4r_finding IN LOCAL MODE
      ENTITY finding
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(findings).
    result = VALUE #( FOR finding IN findings ( %tky = finding-%tky %param = finding ) ).
  ENDMETHOD.


  METHOD acceptrisk.
    LOOP AT keys INTO DATA(key).
      IF zcl_s4r_finding_status=>is_reason( CONV string( key-%param-reason ) ) = abap_false.
        APPEND VALUE #( %tky = key-%tky ) TO failed-finding.
        APPEND VALUE #( %tky               = key-%tky
                        %action-acceptrisk = if_abap_behv=>mk-on
                        %msg               = new_message_with_text(
                                               severity = if_abap_behv_message=>severity-error
                                               text     = 'Say in a few words why the finding is accepted' ) )
          TO reported-finding.
        CONTINUE.
      ENDIF.
      MODIFY ENTITIES OF zr_s4r_finding IN LOCAL MODE
        ENTITY finding
          UPDATE FIELDS ( status reason )
          WITH VALUE #( ( %tky   = key-%tky
                          status = zcl_s4r_finding_status=>c_status-accepted
                          reason = key-%param-reason ) ).
    ENDLOOP.

    READ ENTITIES OF zr_s4r_finding IN LOCAL MODE
      ENTITY finding
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(findings).
    result = VALUE #( FOR finding IN findings ( %tky = finding-%tky %param = finding ) ).
  ENDMETHOD.


  METHOD reopen.
    MODIFY ENTITIES OF zr_s4r_finding IN LOCAL MODE
      ENTITY finding
        UPDATE FIELDS ( status reason )
        WITH VALUE #( FOR key IN keys ( %tky   = key-%tky
                                        status = zcl_s4r_finding_status=>c_status-open
                                        reason = space ) )
      FAILED failed
      REPORTED reported.

    READ ENTITIES OF zr_s4r_finding IN LOCAL MODE
      ENTITY finding
        ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(findings).
    result = VALUE #( FOR finding IN findings ( %tky = finding-%tky %param = finding ) ).
  ENDMETHOD.


  METHOD setinitialstatus.
    MODIFY ENTITIES OF zr_s4r_finding IN LOCAL MODE
      ENTITY finding
        UPDATE FIELDS ( status )
        WITH VALUE #( FOR key IN keys ( %tky = key-%tky status = zcl_s4r_finding_status=>c_status-open ) ).
  ENDMETHOD.


  METHOD checkfingerprint.
    " The same finding must not be imported twice
    READ ENTITIES OF zr_s4r_finding IN LOCAL MODE
      ENTITY finding
        FIELDS ( fingerprint ) WITH CORRESPONDING #( keys )
      RESULT DATA(findings).

    LOOP AT findings INTO DATA(finding).
      SELECT SINGLE @abap_true FROM zs4r_finding
        WHERE fingerprint = @finding-fingerprint AND finding_uuid <> @finding-findinguuid
        INTO @DATA(exists).
      IF sy-subrc = 0 AND exists = abap_true.
        APPEND VALUE #( %tky = finding-%tky ) TO failed-finding.
        APPEND VALUE #( %tky                 = finding-%tky
                        %element-fingerprint = if_abap_behv=>mk-on
                        %msg                 = new_message_with_text(
                                                 severity = if_abap_behv_message=>severity-error
                                                 text     = 'This finding is already in the list' ) )
          TO reported-finding.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.
