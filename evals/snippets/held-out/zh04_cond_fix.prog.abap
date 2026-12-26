REPORT zh04_cond_fix.
DATA gt_konv TYPE TABLE OF konv.
DATA gs_konv LIKE LINE OF gt_konv.
PARAMETERS p_test AS CHECKBOX DEFAULT 'X'.
LOOP AT gt_konv INTO gs_konv.
  gs_konv-kinak = 'X'.
  MODIFY gt_konv FROM gs_konv.
  IF p_test IS INITIAL.
    UPDATE konv FROM gs_konv.   "@ konv-write no-effect
  ENDIF.
ENDLOOP.
DELETE FROM konv WHERE knumv = '0000001234'.   "@ konv-write no-effect
INSERT INTO konv VALUES gs_konv.   "@ konv-write no-effect
INSERT gs_konv INTO TABLE gt_konv.
IF sy-subrc <> 0.
  ROLLBACK WORK.
ENDIF.
