CLASS zh13_stock_repair DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS reset IMPORTING iv_matnr TYPE matnr iv_werks TYPE werks_d.
    METHODS bin IMPORTING iv_matnr TYPE matnr.
    METHODS value IMPORTING iv_matnr TYPE matnr.
    METHODS order_stock.
ENDCLASS.
CLASS zh13_stock_repair IMPLEMENTATION.
  METHOD reset.
    UPDATE mard SET labst = @( CONV labst( 0 ) ), ersda = @sy-datum   "@ material-document-write no-effect
      WHERE matnr = @iv_matnr AND werks = @iv_werks.
  ENDMETHOD.
  METHOD bin.
    UPDATE mard SET lgpbe = 'C-11' WHERE matnr = @iv_matnr.
    UPDATE marc SET dispo = '001' WHERE matnr = @iv_matnr.
  ENDMETHOD.
  METHOD value.
    UPDATE mbew SET lbkum = 0 WHERE matnr = @iv_matnr AND bwkey = '1000'.   "@ material-document-write no-effect
    UPDATE mbew SET zplp1 = 0 WHERE matnr = @iv_matnr AND bwkey = '1000'.
  ENDMETHOD.
  METHOD order_stock.
    DELETE FROM mssa WHERE vbeln = '0000000007'.   "@ material-document-write no-effect
  ENDMETHOD.
ENDCLASS.
