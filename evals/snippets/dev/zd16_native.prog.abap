REPORT zd16_native.
DATA lv_count TYPE i.
EXEC SQL.   "@ native-sql check
  SELECT COUNT(*) INTO :lv_count FROM ZORDERS WHERE MANDT = :sy-mandt
ENDEXEC.
EXEC SQL.   "@ native-sql wrong-result
  SELECT COUNT(*) INTO :lv_count FROM MSEG WHERE MANDT = :sy-mandt
ENDEXEC.
CREATE OBJECT go_stmt TYPE cl_sql_statement.   "@ native-sql check
DATA(lo_stmt) = NEW cl_sql_statement( ).   "@ native-sql check
SELECT COUNT( * ) FROM zorders INTO lv_count.
