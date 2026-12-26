REPORT zh01_discount_report LINE-SIZE 132.
TABLES: vbrk, konv.
SELECT-OPTIONS so_fkdat FOR vbrk-fkdat.
DATA: BEGIN OF it_disc OCCURS 0,
        vbeln LIKE vbrk-vbeln,
        kwert LIKE konv-kwert,
      END OF it_disc.

START-OF-SELECTION.
  SELECT * FROM vbrk WHERE fkdat IN so_fkdat.
    SELECT * FROM konv WHERE knumv = vbrk-knumv   "@ konv-read wrong-result
                         AND kschl IN ('ZDIS','K007').
      it_disc-vbeln = vbrk-vbeln.
      it_disc-kwert = konv-kwert.
      COLLECT it_disc.
    ENDSELECT.
  ENDSELECT.
  LOOP AT it_disc.
    WRITE: / it_disc-vbeln, it_disc-kwert.
  ENDLOOP.
