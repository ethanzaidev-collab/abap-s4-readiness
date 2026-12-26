REPORT zh12_gr_correction.
TABLES mseg.
DATA gt_mseg TYPE TABLE OF mseg WITH HEADER LINE.
SELECT * FROM mseg INTO TABLE gt_mseg WHERE ebeln = '4500000001'.   "@ material-document-read slower
LOOP AT gt_mseg.
  gt_mseg-wempf = 'DOCK 2'.
  MODIFY gt_mseg.
ENDLOOP.
UPDATE mseg FROM TABLE gt_mseg.   "@ material-document-write no-effect
UPDATE mkpf SET xblnr = 'DN-77' WHERE mblnr = gt_mseg-mblnr AND mjahr = gt_mseg-mjahr.   "@ material-document-write no-effect
INSERT INTO mseg VALUES gt_mseg.   "@ material-document-write no-effect
DELETE FROM mseg WHERE mblnr = '5000000009'.   "@ material-document-write no-effect
