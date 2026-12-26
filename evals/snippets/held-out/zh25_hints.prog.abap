REPORT zh25_hints.
SELECT vbeln posnr FROM vbap INTO TABLE gt_a   "@ database-hints cleanup
  WHERE matnr = 'A1'
  %_HINTS MSSQLNT 'OPTION FAST 10'.
SELECT * FROM lips INTO TABLE gt_b WHERE vgbel = '1'   "@ database-hints cleanup
  %_HINTS ORACLE 'INDEX("LIPS" "LIPS~Z1")' ORACLE 'FIRST_ROWS'.
SELECT * FROM lips INTO TABLE gt_b WHERE vgbel = '2'
  %_HINTS HDB 'USE_OLAP_PLAN'.
UPDATE zorders SET done = 'X' WHERE id = '1' %_HINTS DB2 'X'.   "@ database-hints cleanup
WRITE / '%_HINTS ORACLE'.
DELETE FROM zorders WHERE id = '2' %_HINTS SYBASE 'X'.   "@ database-hints cleanup
