REPORT zd05_status_join.
SELECT-OPTIONS s_erdat FOR sy-datum.
SELECT a~vbeln a~kunnr u~gbstk   "@ status-tables wrong-result
  FROM vbak AS a
  INNER JOIN vbuk AS u ON u~vbeln = a~vbeln
  INTO TABLE gt_open
  WHERE a~erdat IN s_erdat
    AND u~gbstk <> 'C'.
SELECT vbeln posnr FROM vbap INTO TABLE gt_items   "@ status-tables wrong-result
  WHERE vbeln IN ( SELECT vbeln FROM vbup WHERE lfsta = 'A' ).
SELECT vbeln FROM vbap INTO TABLE gt_items WHERE matnr = 'VBUK'.
