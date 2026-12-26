REPORT zd22_chain.
DATA: gt_a TYPE TABLE OF konv,
      gv_m1(18),   "@ material-number-length wrong-result
      gv_m2(18).
FORM collect USING iv_matnr TYPE matnr.
  gv_m1 = iv_matnr.
  gv_m2 = sy-uname.
ENDFORM.
FORM dynamic.
  SELECT * FROM ('KONV') INTO TABLE gt_a UP TO 10 ROWS.   "@ konv-read wrong-result
  SELECT * FROM (gv_tab) INTO TABLE gt_a.
ENDFORM.
FORM cursor.
  OPEN CURSOR c1 FOR SELECT * FROM vbuk WHERE gbstk = 'A'.   "@ status-tables wrong-result
ENDFORM.
FORM quoted.
  WRITE / 'SELECT * FROM konv'.
* SELECT * FROM konv INTO TABLE gt_a.
ENDFORM.
