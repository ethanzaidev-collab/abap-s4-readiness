REPORT zh07_price_list.
TABLES: konh, konp, a305.
DATA gv_vakey LIKE konh-vakey.   "@ condition-vakey fails
FIELD-SYMBOLS <konh> TYPE konh.
SELECT * FROM a305 WHERE kappl = 'V' AND kschl = 'PR00' AND vkorg = '1000'.
  SELECT SINGLE * FROM konh WHERE knumh = a305-knumh.
  gv_vakey = konh-vakey.   "@ condition-vakey fails
  SELECT * FROM konp WHERE knumh = a305-knumh AND loevm_ko = space.
    WRITE: / gv_vakey, konp-kbetr.
  ENDSELECT.
ENDSELECT.
SELECT knumh FROM konh INTO TABLE gt_knumh WHERE vakey = '100000001'.   "@ condition-vakey fails
SELECT SINGLE vakey FROM nach INTO gv_out WHERE knumh = '1'.   "@ condition-vakey fails
SELECT knumh kschl datab FROM konh INTO TABLE gt_heads WHERE datbi >= sy-datum.
ASSIGN gt_konh[ 1 ] TO <konh>.
IF <konh>-vakey(4) = '1000'.   "@ condition-vakey fails
ENDIF.
gv_table_name = 'VAKEY'.
