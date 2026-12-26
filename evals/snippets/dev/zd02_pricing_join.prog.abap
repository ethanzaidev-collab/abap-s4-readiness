REPORT zd02_pricing_join.
PARAMETERS p_kunnr TYPE vbak-kunnr.
DATA lv_count TYPE i.

SELECT h~vbeln, k~kposn, k~kschl, k~kwert   "@ konv-read wrong-result
  FROM vbak AS h
  INNER JOIN konv AS k ON k~knumv = h~knumv
  WHERE h~kunnr = @p_kunnr
  INTO TABLE @DATA(lt_values).

SELECT vbak~vbeln konv~kwert   "@ konv-read wrong-result
  INTO CORRESPONDING FIELDS OF TABLE lt_values
  FROM vbak INNER JOIN konv ON konv~knumv = vbak~knumv
  WHERE vbak~kunnr = p_kunnr.

SELECT COUNT( * ) FROM vbak INTO lv_count   "@ konv-read wrong-result
  WHERE EXISTS ( SELECT * FROM konv WHERE knumv = vbak~knumv AND kschl = 'ZDIS' ).

SELECT * FROM prcd_elements INTO TABLE @DATA(lt_new) WHERE knumv = '0000000001'.
SELECT * FROM v_konv INTO TABLE @DATA(lt_view) WHERE knumv = '0000000001'.
SELECT * FROM konh INTO TABLE @DATA(lt_konh) WHERE kschl = 'PR00'.
SELECT * FROM konp INTO TABLE @DATA(lt_konp) WHERE kschl = 'PR00'.
