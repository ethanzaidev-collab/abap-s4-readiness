CLASS zh16_totals_reset DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS reset_customer IMPORTING iv_kunnr TYPE kna1-kunnr.
    METHODS reset_ledger.
    METHODS line_item.
    METHODS read_only.
ENDCLASS.
CLASS zh16_totals_reset IMPLEMENTATION.
  METHOD reset_customer.
    DATA lt_knc3 TYPE STANDARD TABLE OF knc3.
    DELETE knc3 FROM TABLE lt_knc3.   "@ fi-index-write fails
    MODIFY knc1 FROM @( VALUE #( kunnr = iv_kunnr ) ).   "@ fi-index-write fails
  ENDMETHOD.
  METHOD reset_ledger.
    UPDATE faglflext SET hsl01 = 0 WHERE rbukrs = '1000'.   "@ fi-index-write fails
    DELETE FROM cosp WHERE objnr = 'KS10000000001000'.   "@ fi-index-write fails
  ENDMETHOD.
  METHOD line_item.
    UPDATE faglflexa SET sgtxt = 'x' WHERE rbukrs = '1000'.   "@ fi-index-write no-effect
    INSERT anep FROM TABLE @lt_anep.   "@ fi-index-write no-effect
  ENDMETHOD.
  METHOD read_only.
    SELECT hsl01 FROM faglflext WHERE rbukrs = '1000' INTO TABLE @DATA(lt_total).
    SELECT * FROM coep WHERE kokrs = '1000' INTO TABLE @DATA(lt_coep).
    SELECT SUM( wrbtr ) FROM bsik WHERE lifnr = '1' INTO @DATA(lv_sum).
  ENDMETHOD.
ENDCLASS.
