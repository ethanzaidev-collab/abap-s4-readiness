CLASS zh08_vakey_method DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_key,
             vkorg TYPE vkorg,
             vakey TYPE c LENGTH 60,
           END OF ty_key.
    METHODS build IMPORTING is_konh TYPE konh is_key TYPE ty_key RETURNING VALUE(rv_key) TYPE string.
ENDCLASS.
CLASS zh08_vakey_method IMPLEMENTATION.
  METHOD build.
    rv_key = is_konh-vadat.   "@ condition-vakey fails
    rv_key = is_key-vakey.
    rv_key = is_konh-knumh.
  ENDMETHOD.
ENDCLASS.
