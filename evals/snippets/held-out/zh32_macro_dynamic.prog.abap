REPORT zh32_macro_dynamic.
DATA gv_tab TYPE tabname VALUE 'KONV'.
DATA gt_any TYPE STANDARD TABLE OF konv.
DEFINE read_conditions.
  SELECT * FROM konv INTO TABLE gt_any WHERE knumv = &1.
END-OF-DEFINITION.
read_conditions '0000000001'.   "@ konv-read wrong-result
gv_tab = 'VBUK'.
SELECT * FROM (gv_tab) INTO TABLE gt_any.   "@ status-tables wrong-result
DATA gv_tcode TYPE sy-tcode.
gv_tcode = 'XD01'.
CALL TRANSACTION gv_tcode.   "@ replaced-transactions changed
