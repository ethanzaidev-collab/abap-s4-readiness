REPORT zh20_partner_lookup.
DATA: it_vbpa LIKE vbpa OCCURS 0 WITH HEADER LINE,
      it_kna1 LIKE kna1 OCCURS 0 WITH HEADER LINE,
      it_adrc LIKE adrc OCCURS 0 WITH HEADER LINE.
SELECT * FROM vbpa INTO TABLE it_vbpa WHERE vbeln = '1'.   "@ implicit-order wrong-result
SELECT * FROM kna1 INTO TABLE it_kna1.   "@ implicit-order wrong-result
SELECT * FROM adrc INTO TABLE it_adrc.
SORT it_adrc BY addrnumber.
DELETE ADJACENT DUPLICATES FROM it_vbpa COMPARING kunnr.
LOOP AT it_vbpa.
  READ TABLE it_kna1 WITH KEY kunnr = it_vbpa-kunnr BINARY SEARCH.
  READ TABLE it_adrc WITH KEY addrnumber = it_kna1-adrnr BINARY SEARCH.
  WRITE: / it_kna1-name1, it_adrc-city1.
ENDLOOP.
