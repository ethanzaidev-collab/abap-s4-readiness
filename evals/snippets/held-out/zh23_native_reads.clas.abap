CLASS zh23_native_reads DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS conditions RAISING cx_sql_exception.
    METHODS own_table RAISING cx_sql_exception.
    METHODS version.
    METHODS harmless.
ENDCLASS.
CLASS zh23_native_reads IMPLEMENTATION.
  METHOD conditions.
    DATA(lv_sql) = `SELECT KWERT FROM KONV WHERE KNUMV = '1'`.
    DATA(lo_result) = NEW cl_sql_statement( )->execute_query( `SELECT KWERT FROM KONV WHERE KNUMV = '1'` ).   "@ native-sql wrong-result
  ENDMETHOD.
  METHOD own_table.
    DATA lo_con TYPE REF TO cl_sql_connection.
    lo_con = cl_sql_connection=>get_connection( 'LEGACY' ).   "@ native-sql check
    DATA(lo_prep) = NEW cl_sql_prepared_statement( `SELECT * FROM ZORDERS WHERE ID = ?` ).   "@ native-sql check
  ENDMETHOD.
  METHOD version.
    DATA lv_version TYPE c LENGTH 40.
    EXEC SQL.   "@ native-sql check
      SELECT BANNER INTO :lv_version FROM V$VERSION
    ENDEXEC.
  ENDMETHOD.
  METHOD harmless.
    DATA(lv_text) = `EXEC SQL is not used here`.
    SELECT COUNT(*) FROM zorders INTO @DATA(lv_count).
  ENDMETHOD.
ENDCLASS.
