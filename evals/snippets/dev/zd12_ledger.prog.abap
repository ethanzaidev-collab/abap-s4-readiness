REPORT zd12_ledger.
SELECT SINGLE * FROM mlhd INTO ls_mlhd WHERE belnr = '1'.   "@ material-ledger-tables changed
SELECT * FROM ckmlcr INTO TABLE lt_cr WHERE kalnr = '000100000001'.   "@ material-ledger-tables changed
SELECT * FROM ckmlhd INTO TABLE lt_hd WHERE kalnr = '000100000001'.
UPDATE mlit SET urzeile = '1' WHERE belnr = '1'.   "@ material-ledger-tables changed
CALL FUNCTION 'CKMS_PERIOD_READ_WITH_ITAB'.
