REPORT zd07_matnr_length.
DATA lv_material TYPE c LENGTH 18.   "@ material-number-length wrong-result
DATA lv_mat18(18) TYPE c.   "@ material-number-length wrong-result
DATA lv_charge TYPE c LENGTH 18.
DATA lv_long TYPE c LENGTH 40.
DATA lv_ok TYPE matnr.
DATA ls_mara TYPE mara.
TYPES: BEGIN OF ty_file,
         werks TYPE c LENGTH 4,
         matnr TYPE c LENGTH 18,   "@ material-number-length wrong-result
         menge TYPE c LENGTH 15,
       END OF ty_file.

SELECT SINGLE * FROM mara INTO ls_mara WHERE matnr = lv_ok.
lv_material = ls_mara-matnr.
MOVE ls_mara-matnr TO lv_mat18.
lv_charge = 'LOT-2024'.
lv_long = ls_mara-matnr.
lv_ok = ls_mara-matnr.
WRITE / ls_mara-matnr(18).   "@ material-number-length wrong-result
lv_key = ls_mara-matnr+0(18).   "@ material-number-length wrong-result
lv_prefix = ls_mara-matnr(3).
lv_key = ls_mara-ernam(12).
