REPORT zh24_exec_sql_status.
DATA: lv_vbeln(10), lv_gbstk.
EXEC SQL PERFORMING show_row.   "@ native-sql wrong-result
  SELECT VBELN, GBSTK INTO :lv_vbeln, :lv_gbstk
    FROM VBUK WHERE MANDT = :sy-mandt AND GBSTK <> 'C'
ENDEXEC.
FORM show_row.
  WRITE: / lv_vbeln, lv_gbstk.
ENDFORM.
