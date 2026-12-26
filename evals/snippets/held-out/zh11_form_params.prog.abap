REPORT zh11_form_params.
PARAMETERS pa_matnr TYPE mara-matnr.
DATA gv_m TYPE char18.   "@ material-number-length wrong-result
DATA gv_n TYPE char18.
PERFORM show USING pa_matnr.
gv_m = pa_matnr.
gv_n = sy-repid.
FORM show USING pv_matnr TYPE matnr.
  WRITE / pv_matnr.
ENDFORM.
FORM first_item TABLES pt_vbap STRUCTURE vbap.
  DATA lv_c(18).   "@ material-number-length wrong-result
  READ TABLE pt_vbap INDEX 1.
  lv_c = pt_vbap-matnr.
ENDFORM.
