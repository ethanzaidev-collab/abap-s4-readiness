REPORT zd06_vakey.
DATA ls_konh TYPE konh.
DATA lv_key TYPE konh-vakey.   "@ condition-vakey fails
DATA: BEGIN OF ls_own,
        vakey TYPE c LENGTH 100,
      END OF ls_own.
SELECT knumh vakey datab datbi FROM konh INTO TABLE gt_konh   "@ condition-vakey fails
  WHERE kappl = 'V' AND kschl = 'PR00'.
SELECT knumh datab FROM konh INTO TABLE gt_valid   "@ condition-vakey fails
  WHERE kappl = 'V' AND vakey LIKE '1000%'.
SELECT SINGLE * FROM konh INTO ls_konh WHERE knumh = '0000000001'.
lv_vkorg = ls_konh-vakey(4).   "@ condition-vakey fails
lv_vkorg = ls_own-vakey(4).
SELECT knumh datab datbi FROM konh INTO TABLE gt_konh WHERE kschl = 'PR00'.
