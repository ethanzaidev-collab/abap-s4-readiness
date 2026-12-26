REPORT zh06_delivery_monitor.
DATA: gt_likp TYPE TABLE OF likp, gs_likp TYPE likp.
DATA: gt_stat TYPE TABLE OF vbuk, gs_stat TYPE vbuk.
SELECT * FROM likp INTO TABLE gt_likp WHERE wadat = sy-datum.
IF NOT gt_likp[] IS INITIAL.
  SELECT vbeln wbstk FROM vbuk   "@ status-tables wrong-result; implicit-order wrong-result
    INTO CORRESPONDING FIELDS OF TABLE gt_stat
    FOR ALL ENTRIES IN gt_likp
    WHERE vbeln = gt_likp-vbeln.
ENDIF.
LOOP AT gt_likp INTO gs_likp.
  READ TABLE gt_stat INTO gs_stat WITH KEY vbeln = gs_likp-vbeln BINARY SEARCH.
  CHECK sy-subrc = 0 AND gs_stat-wbstk <> 'C'.
  WRITE: / gs_likp-vbeln.
ENDLOOP.
SELECT likp~vbeln FROM likp LEFT OUTER JOIN vbuk ON vbuk~vbeln = likp~vbeln   "@ status-tables wrong-result
  INTO TABLE gt_result WHERE vbuk~kostk = 'A'.
