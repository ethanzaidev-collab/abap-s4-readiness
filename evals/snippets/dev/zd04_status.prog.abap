REPORT zd04_status.
DATA lv_vbeln TYPE vbeln_va.
DATA lv_deliv TYPE likp-vbeln.
DATA lv_doc   TYPE vbeln.
DATA lv_gbstk TYPE vbuk-gbstk.
DATA lt_vbup  TYPE STANDARD TABLE OF vbup.

SELECT SINGLE gbstk FROM vbuk INTO lv_gbstk WHERE vbeln = lv_vbeln.   "@ status-tables wrong-result
SELECT SINGLE wbstk FROM vbuk INTO lv_gbstk WHERE vbeln = lv_deliv.   "@ status-tables wrong-result
SELECT SINGLE gbstk FROM vbuk INTO lv_gbstk WHERE vbeln = lv_doc.   "@ status-tables wrong-result
SELECT * FROM vbup INTO TABLE lt_vbup WHERE vbeln = lv_vbeln.   "@ status-tables wrong-result
SELECT SINGLE gbstk FROM vbak INTO lv_gbstk WHERE vbeln = lv_vbeln.
UPDATE vbuk SET cmgst = 'D' WHERE vbeln = lv_vbeln.   "@ status-tables no-effect
