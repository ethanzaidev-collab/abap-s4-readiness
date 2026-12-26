REPORT zd14_order_binary.
TYPES: BEGIN OF ty_item, vbeln TYPE vbap-vbeln, posnr TYPE vbap-posnr, netwr TYPE vbap-netwr, END OF ty_item.
DATA lt_item TYPE STANDARD TABLE OF ty_item.
DATA lt_sorted TYPE STANDARD TABLE OF ty_item.
DATA lt_typed TYPE SORTED TABLE OF ty_item WITH UNIQUE KEY vbeln posnr.
DATA ls_item TYPE ty_item.

SELECT vbeln posnr netwr FROM vbap INTO TABLE lt_item WHERE erdat = sy-datum.   "@ implicit-order wrong-result
READ TABLE lt_item INTO ls_item WITH KEY vbeln = '1' posnr = '000010' BINARY SEARCH.

SELECT vbeln posnr netwr FROM vbap INTO TABLE lt_sorted WHERE erdat = sy-datum.
SORT lt_sorted BY vbeln posnr.
READ TABLE lt_sorted INTO ls_item WITH KEY vbeln = '1' posnr = '000010' BINARY SEARCH.

SELECT vbeln posnr netwr FROM vbap INTO TABLE lt_sorted WHERE erdat = sy-datum ORDER BY vbeln posnr.
READ TABLE lt_sorted INTO ls_item WITH KEY vbeln = '1' posnr = '000010' BINARY SEARCH.

SELECT vbeln posnr netwr FROM vbap INTO TABLE lt_typed WHERE erdat = sy-datum.
READ TABLE lt_typed INTO ls_item WITH KEY vbeln = '1' posnr = '000010' BINARY SEARCH.
READ TABLE lt_typed INTO ls_item INDEX 1.
