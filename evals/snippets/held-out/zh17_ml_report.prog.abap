REPORT zh17_ml_report.
DATA gs_mlit TYPE mlit.
SELECT h~belnr p~matnr   "@ material-ledger-tables changed
  FROM mlhd AS h INNER JOIN mlit AS p ON p~belnr = h~belnr AND p~kjahr = h~kjahr
  INTO TABLE gt_docs WHERE h~bldat = sy-datum.
SELECT SINGLE salk3 FROM ckmlcr INTO gv_value WHERE kalnr = gv_kalnr AND bdatj = '2025' AND poper = '006'.   "@ material-ledger-tables changed
SELECT SUM( lbkum ) FROM ckmlpp INTO gv_qty WHERE kalnr = gv_kalnr.   "@ material-ledger-tables changed
SELECT * FROM ckmi1 UP TO 100 ROWS INTO TABLE gt_index.   "@ material-ledger-tables changed
SELECT * FROM mldoc INTO TABLE gt_new WHERE kalnr = gv_kalnr.
CALL FUNCTION 'CKML_F_DOCUMENT_READ_MLHD'
  EXPORTING
    i_belnr = gv_belnr.
DELETE FROM mlcd WHERE kalnr = gv_kalnr.   "@ material-ledger-tables changed
