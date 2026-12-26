REPORT zh15_dunning_text.
TABLES: bsid, bsad.
DATA lt_bsid TYPE TABLE OF bsid.
DATA ls_bsid TYPE bsid.
SELECT * FROM bsid INTO TABLE lt_bsid WHERE bukrs = '1000' AND mansp = 'A'.
LOOP AT lt_bsid INTO ls_bsid.
  ls_bsid-mansp = space.
  MODIFY lt_bsid FROM ls_bsid.
  UPDATE bseg SET mansp = space WHERE bukrs = ls_bsid-bukrs AND belnr = ls_bsid-belnr AND gjahr = ls_bsid-gjahr.
  UPDATE bsid SET mansp = space   "@ fi-index-write fails
    WHERE bukrs = ls_bsid-bukrs AND belnr = ls_bsid-belnr AND gjahr = ls_bsid-gjahr.
ENDLOOP.
MOVE-CORRESPONDING ls_bsid TO bsad.
INSERT bsad.   "@ fi-index-write fails
DELETE lt_bsid WHERE umskz <> space.
