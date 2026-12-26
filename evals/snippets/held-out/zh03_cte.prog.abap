REPORT zh03_cte.
WITH +heads AS ( SELECT vbeln, knumv FROM vbak WHERE erdat = @sy-datum ),   "@ konv-read wrong-result
     +values AS ( SELECT h~vbeln, SUM( k~kwert ) AS total
                    FROM +heads AS h INNER JOIN konv AS k ON k~knumv = h~knumv
                    GROUP BY h~vbeln )
  SELECT * FROM +values INTO TABLE @DATA(lt_totals).
SELECT vbeln FROM vbak WHERE erdat = @sy-datum
  UNION ALL
SELECT vbeln FROM likp WHERE erdat = @sy-datum
  INTO TABLE @DATA(lt_docs).
