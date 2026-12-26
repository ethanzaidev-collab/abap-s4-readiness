REPORT zd13_tcodes.
CONSTANTS gc_create TYPE sy-tcode VALUE 'XD01'.
DATA lv_tcode TYPE sy-tcode.
SET PARAMETER ID 'KUN' FIELD gv_kunnr.
CALL TRANSACTION 'XD03' AND SKIP FIRST SCREEN.   "@ replaced-transactions changed
CALL TRANSACTION gc_create USING gt_bdc MODE 'N'.   "@ replaced-transactions changed
CALL TRANSACTION 'MB1A' USING gt_bdc MODE 'E'.   "@ replaced-transactions changed
LEAVE TO TRANSACTION 'FD32'.   "@ replaced-transactions fails
CALL TRANSACTION 'XD06'.   "@ replaced-transactions fails
CALL TRANSACTION 'VA03' AND SKIP FIRST SCREEN.
CALL TRANSACTION 'MIGO'.
CALL TRANSACTION lv_tcode.
CALL FUNCTION 'ABAP4_CALL_TRANSACTION'   "@ replaced-transactions changed
  EXPORTING
    tcode = 'MK03'.
WRITE / 'XD01'.
IF sy-tcode = 'XD02'.
ENDIF.
