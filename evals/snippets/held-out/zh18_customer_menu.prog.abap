REPORT zh18_customer_menu.
CONSTANTS: BEGIN OF gc_tcode,
             change TYPE sy-tcode VALUE 'XD02',
             order  TYPE sy-tcode VALUE 'VA01',
           END OF gc_tcode.
DATA gv_ucomm TYPE sy-ucomm.
AT USER-COMMAND.
  CASE sy-ucomm.
    WHEN 'CHNG'.
      CALL TRANSACTION gc_tcode-change AND SKIP FIRST SCREEN.   "@ replaced-transactions changed
    WHEN 'ORDR'.
      CALL TRANSACTION gc_tcode-order.
    WHEN 'VEND'.
      CALL TRANSACTION 'XK03' WITH AUTHORITY-CHECK AND SKIP FIRST SCREEN.   "@ replaced-transactions changed
    WHEN 'XD03'.
      MESSAGE 'Display XD03' TYPE 'S'.
    WHEN 'CRED'.
      CALL TRANSACTION 'VKM1'.   "@ replaced-transactions changed
    WHEN 'DOCU'.
      SET PARAMETER ID 'MBN' FIELD gv_mblnr.
      CALL TRANSACTION 'MB03' AND SKIP FIRST SCREEN.   "@ replaced-transactions changed
    WHEN 'BACK'.
      LEAVE TO TRANSACTION 'SESSION_MANAGER'.
  ENDCASE.
