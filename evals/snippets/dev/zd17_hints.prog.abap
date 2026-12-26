REPORT zd17_hints.
SELECT * FROM vbap INTO TABLE gt_vbap WHERE matnr = 'A1'   "@ database-hints cleanup
  %_HINTS ORACLE 'INDEX("VBAP" "VBAP~Z01")'.
SELECT * FROM vbap INTO TABLE gt_vbap WHERE matnr = 'A1'
  %_HINTS HDB 'NO_INLINE'.
SELECT * FROM vbap INTO TABLE gt_vbap WHERE matnr = 'A1'   "@ database-hints cleanup
  %_HINTS DB6 'IXSCAN' HDB 'NO_INLINE'.
