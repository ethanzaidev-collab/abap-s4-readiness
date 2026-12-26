REPORT zd09_matdoc_write.
DATA ls_mseg TYPE mseg.
DATA mkpf TYPE STANDARD TABLE OF mkpf.
UPDATE mseg SET sgtxt = 'corrected' WHERE mblnr = '5000000001' AND mjahr = '2024'.   "@ material-document-write no-effect
UPDATE mkpf SET bktxt = 'corrected' WHERE mblnr = '5000000001'.   "@ material-document-write no-effect
MODIFY mseg FROM ls_mseg.   "@ material-document-write no-effect
DELETE mkpf WHERE budat < '20200101'.
UPDATE mard SET labst = 0 WHERE matnr = 'A1' AND werks = '1000'.   "@ material-document-write no-effect
UPDATE mard SET lgpbe = 'B-07' WHERE matnr = 'A1' AND werks = '1000'.
UPDATE mbew SET salk3 = 0 lbkum = 0 WHERE matnr = 'A1'.   "@ material-document-write no-effect
UPDATE mbew SET bklas = '3000' WHERE matnr = 'A1'.
