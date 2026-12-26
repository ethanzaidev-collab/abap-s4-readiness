CLASS zh26_containers DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS count_atab RETURNING VALUE(rv_count) TYPE i.
    METHODS buffer IMPORTING is_row TYPE cdcls.   "@ pool-cluster-container fails
    METHODS pools.
    METHODS logical.
ENDCLASS.
CLASS zh26_containers IMPLEMENTATION.
  METHOD count_atab.
    SELECT COUNT(*) FROM atab INTO @rv_count.   "@ pool-cluster-container fails
  ENDMETHOD.
  METHOD buffer.
    DATA ls_row LIKE is_row.
    ls_row = is_row.
  ENDMETHOD.
  METHOD pools.
    DATA lt_pool TYPE STANDARD TABLE OF dd06v.   "@ pool-cluster-container fails
    SELECT sqltab FROM dd06l INTO TABLE @DATA(lt_name) WHERE sqlclass = 'POOL'.   "@ pool-cluster-container fails
  ENDMETHOD.
  METHOD logical.
    DATA ls_cdpos TYPE cdpos.
    SELECT * FROM bseg WHERE bukrs = '1000' AND belnr = '1' AND gjahr = '2025' INTO TABLE @DATA(lt_bseg).
    SELECT COUNT(*) FROM doktl WHERE id = 'DE' INTO @DATA(lv_lines).
  ENDMETHOD.
ENDCLASS.
