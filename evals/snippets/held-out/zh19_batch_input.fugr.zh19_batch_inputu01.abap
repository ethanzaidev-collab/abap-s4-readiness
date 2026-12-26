FUNCTION zh19_post_goods_issue.
*"----------------------------------------------------------------------
*"*"Local Interface:
*"  IMPORTING
*"     VALUE(IV_MODE) TYPE  CTU_MODE
*"----------------------------------------------------------------------
  DATA lt_bdc TYPE STANDARD TABLE OF bdcdata.
  DATA lt_msg TYPE STANDARD TABLE OF bdcmsgcoll.
  CALL TRANSACTION 'MB1B' USING lt_bdc MODE iv_mode UPDATE 'S' MESSAGES INTO lt_msg.   "@ replaced-transactions changed
  CALL TRANSACTION 'ME21N' USING lt_bdc MODE iv_mode MESSAGES INTO lt_msg.
  CALL FUNCTION 'ABAP4_CALL_TRANSACTION' DESTINATION 'NONE'   "@ replaced-transactions changed
    EXPORTING
      tcode     = 'VD02'
    TABLES
      using_tab = lt_bdc.
  CALL FUNCTION 'BAPI_GOODSMVT_CREATE'.
ENDFUNCTION.
