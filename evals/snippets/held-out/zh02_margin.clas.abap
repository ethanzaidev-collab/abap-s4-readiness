CLASS zh02_margin DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES tt_konv TYPE STANDARD TABLE OF konv WITH DEFAULT KEY.
    METHODS load IMPORTING it_knumv TYPE tt_konv RETURNING VALUE(rt_konv) TYPE tt_konv.
    METHODS freight IMPORTING iv_knumv TYPE vbak-knumv RETURNING VALUE(rv_sum) TYPE konv-kwert.
    METHODS copy_conditions CHANGING ct_konv TYPE tt_konv.
    METHODS has_price IMPORTING iv_knumv TYPE vbak-knumv RETURNING VALUE(rv_yes) TYPE abap_bool.
ENDCLASS.
CLASS zh02_margin IMPLEMENTATION.
  METHOD load.
    CHECK it_knumv IS NOT INITIAL.
    SELECT * FROM konv   "@ konv-read wrong-result
      FOR ALL ENTRIES IN @it_knumv
      WHERE knumv = @it_knumv-knumv
      INTO TABLE @rt_konv.
  ENDMETHOD.
  METHOD freight.
    SELECT SUM( kwert ) FROM konv INTO @rv_sum   "@ konv-read wrong-result
      WHERE knumv = @iv_knumv AND kschl = 'HB00'.
  ENDMETHOD.
  METHOD copy_conditions.
    DATA lt_konv LIKE ct_konv.
    lt_konv = ct_konv.
    DELETE lt_konv WHERE kinak <> space.
    INSERT LINES OF lt_konv INTO TABLE ct_konv.
    MODIFY konv FROM TABLE lt_konv.   "@ konv-write no-effect
  ENDMETHOD.
  METHOD has_price.
    SELECT SINGLE @abap_true FROM konv WHERE knumv = @iv_knumv AND kschl = 'PR00' INTO @rv_yes.   "@ konv-read wrong-result
  ENDMETHOD.
ENDCLASS.
