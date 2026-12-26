REPORT zd10_matdoc_read.
DATA lt_mseg TYPE STANDARD TABLE OF mseg.
SELECT k~budat s~matnr s~menge s~shkzg   "@ material-document-read slower
  FROM mkpf AS k INNER JOIN mseg AS s
    ON s~mblnr = k~mblnr AND s~mjahr = k~mjahr
  INTO TABLE gt_moves
  WHERE k~budat IN s_budat.
SELECT * FROM mseg INTO TABLE lt_mseg WHERE matnr = 'A1'.   "@ material-document-read slower
SELECT SINGLE labst FROM mard INTO lv_labst WHERE matnr = 'A1' AND werks = '1000'.   "@ material-document-read slower
SELECT SINGLE dispo FROM marc INTO lv_dispo WHERE matnr = 'A1' AND werks = '1000'.
SELECT SINGLE FOR UPDATE * FROM mkpf INTO ls_mkpf WHERE mblnr = '1' AND mjahr = '2024'.   "@ material-document-read wrong-result
LOOP AT lt_mseg INTO ls_mseg.
ENDLOOP.
SELECT * FROM matdoc INTO TABLE lt_doc WHERE matnr = 'A1'.
