REPORT zd03_pricing_write.
DATA: ls_konv TYPE konv,
      konv    TYPE STANDARD TABLE OF konv WITH HEADER LINE.

UPDATE konv SET kwert = 0 WHERE knumv = '0000004711' AND kschl = 'ZDIS'.   "@ konv-write no-effect
INSERT konv FROM ls_konv.   "@ konv-write no-effect
APPEND ls_konv TO konv.
LOOP AT konv.
  konv-kwert = 0.
  MODIFY konv.
ENDLOOP.
DELETE konv WHERE kschl = 'ZDIS'.
SORT konv BY kposn.
