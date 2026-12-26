REPORT zh09_label_print.
DATA: BEGIN OF gs_label,
        matnr(18) TYPE c,   "@ material-number-length wrong-result
        maktx(40) TYPE c,
        ean11(18) TYPE c,
      END OF gs_label.
DATA gv_barcode(18) TYPE c.   "@ material-number-length wrong-result
DATA gv_serial(18) TYPE c.
DATA gs_mara LIKE mara.
DATA gs_equi TYPE equi.
MOVE-CORRESPONDING gs_mara TO gs_label.
gv_barcode = gs_mara-matnr.
gv_serial = gs_equi-sernr.
CONCATENATE gs_mara-matnr(18) '1000' INTO gv_key RESPECTING BLANKS.   "@ material-number-length wrong-result
CONCATENATE gs_mara-matnr '1000' INTO gv_key SEPARATED BY '/'.
WRITE gs_mara-matnr TO gv_long.
IF gs_mara-matnr(1) = 'Z'.
ENDIF.
