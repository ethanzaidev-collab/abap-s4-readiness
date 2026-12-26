REPORT zd11_fi_write.
TABLES bsid.
DATA ls_bsik TYPE bsik.
DATA lt_bsis TYPE STANDARD TABLE OF bsis.
SELECT * FROM bsid INTO TABLE gt_open WHERE bukrs = '1000' AND kunnr = '0000100001'.
SELECT * FROM bsis INTO TABLE lt_bsis WHERE bukrs = '1000' AND hkont = '0000113100'.
UPDATE bsid SET zuonr = 'X' WHERE bukrs = '1000' AND belnr = '1800000001'.   "@ fi-index-write fails
MODIFY bsik FROM ls_bsik.   "@ fi-index-write fails
INSERT bsis FROM TABLE lt_bsis.   "@ fi-index-write fails
DELETE FROM knc1 WHERE kunnr = '0000100001'.   "@ fi-index-write fails
UPDATE coep SET sgtxt = 'X' WHERE belnr = '0100000001'.   "@ fi-index-write no-effect
UPDATE anlc SET kansw = 0 WHERE anln1 = '000000100000'.   "@ fi-index-write no-effect
UPDATE bseg SET sgtxt = 'X' WHERE belnr = '1800000001'.
DELETE lt_bsis WHERE hkont = '0000113100'.
UPDATE anla SET txt50 = 'X' WHERE anln1 = '000000100000'.
