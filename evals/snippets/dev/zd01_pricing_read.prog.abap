REPORT zd01_pricing_read.
TABLES vbak.
TYPES: BEGIN OF ty_cond,
         kposn TYPE konv-kposn,
         kschl TYPE konv-kschl,
         kwert TYPE konv-kwert,
       END OF ty_cond.
DATA lt_cond TYPE STANDARD TABLE OF ty_cond.
DATA lt_konv TYPE STANDARD TABLE OF konv.
DATA ls_konv TYPE konv.
DATA lv_sum TYPE konv-kwert.
PARAMETERS p_vbeln TYPE vbak-vbeln.

START-OF-SELECTION.
  SELECT SINGLE * FROM vbak WHERE vbeln = p_vbeln.
  SELECT kposn kschl kwert FROM konv   "@ konv-read wrong-result
    INTO TABLE lt_cond
    WHERE knumv = vbak-knumv.
  SELECT * FROM konv INTO TABLE lt_konv WHERE knumv = vbak-knumv.   "@ konv-read wrong-result
  LOOP AT lt_konv INTO ls_konv WHERE kschl = 'PR00'.
    lv_sum = lv_sum + ls_konv-kwert.
  ENDLOOP.
  WRITE: / lv_sum.
