REPORT zh14_receipts.
SELECT-OPTIONS s_budat FOR sy-datum.
SELECT s~matnr, s~werks, SUM( s~menge ) AS menge   "@ material-document-read slower
  FROM mseg AS s
  INNER JOIN mkpf AS k ON k~mblnr = s~mblnr AND k~mjahr = s~mjahr
  WHERE k~budat IN @s_budat AND s~bwart IN ( '101', '102' )
  GROUP BY s~matnr, s~werks
  INTO TABLE @DATA(lt_sum).
SELECT charg, clabs FROM mchb WHERE matnr = 'A1' INTO TABLE @DATA(lt_batch).   "@ material-document-read slower
SELECT SINGLE FOR UPDATE * FROM mseg INTO @DATA(ls_lock)   "@ material-document-read wrong-result
  WHERE mblnr = '5000000001' AND mjahr = '2025' AND zeile = '0001'.
SELECT matnr, werks FROM marc WHERE dispo = '001' INTO TABLE @DATA(lt_marc).
SELECT matnr, bklas FROM mbew WHERE bwkey = '1000' INTO TABLE @DATA(lt_mbew).
IF lt_sum IS NOT INITIAL AND line_exists( lt_batch[ charg = 'X' ] ).
  WRITE / 'MKPF'.
ENDIF.
