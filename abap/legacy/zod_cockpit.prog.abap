*&---------------------------------------------------------------------*
*& Order desk: list of open orders, with jumps to customer and receipt
*&---------------------------------------------------------------------*
REPORT zod_cockpit.

TABLES vbak.
PARAMETERS pa_kunnr TYPE vbak-kunnr OBLIGATORY.
SELECT-OPTIONS so_erdat FOR vbak-erdat.

DATA gt_order TYPE STANDARD TABLE OF vbak.
DATA gs_order TYPE vbak.
DATA gv_count TYPE i.
DATA go_price TYPE REF TO zcl_od_price.
DATA gv_value TYPE konv-kwert.

START-OF-SELECTION.
  SELECT * FROM vbak INTO TABLE gt_order
    WHERE kunnr = pa_kunnr AND erdat IN so_erdat
    %_HINTS ORACLE 'INDEX("VBAK" "VBAK~Z01")'.

  EXEC SQL.
    SELECT COUNT(*) INTO :gv_count FROM MSEG WHERE MANDT = :sy-mandt
  ENDEXEC.
  WRITE: / 'Goods movements in total:', gv_count.

  CREATE OBJECT go_price.
  LOOP AT gt_order INTO gs_order.
    gv_value = go_price->net_value( gs_order-vbeln ).
    WRITE: / gs_order-vbeln HOTSPOT, gs_order-erdat, gv_value.
    HIDE gs_order-vbeln.
  ENDLOOP.

AT LINE-SELECTION.
  CASE sy-lsind.
    WHEN 1.
      SET PARAMETER ID 'KUN' FIELD pa_kunnr.
      CALL TRANSACTION 'XD03' AND SKIP FIRST SCREEN.
    WHEN OTHERS.
      CALL TRANSACTION 'MB03'.
  ENDCASE.
