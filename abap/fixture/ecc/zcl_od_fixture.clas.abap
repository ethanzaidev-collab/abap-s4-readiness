"! Fills the tables the way SAP ERP keeps the data.
"! It writes to tables with the names of SAP tables. It belongs to the stub
"! database of this repository and must never be imported into a real system.
CLASS zcl_od_fixture DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    CLASS-METHODS clear.
    CLASS-METHODS add_order
      IMPORTING iv_vbeln TYPE vbeln_va
                iv_kunnr TYPE vbak-kunnr
                iv_gbstk TYPE vbuk-gbstk
                iv_old   TYPE abap_bool DEFAULT abap_false.
    CLASS-METHODS add_item
      IMPORTING iv_vbeln TYPE vbeln_va
                iv_posnr TYPE vbap-posnr
                iv_lfsta TYPE vbup-lfsta.
    CLASS-METHODS add_condition
      IMPORTING iv_vbeln TYPE vbeln_va
                iv_posnr TYPE konv-kposn
                iv_kschl TYPE konv-kschl
                iv_kwert TYPE konv-kwert.
    CLASS-METHODS add_receipt
      IMPORTING iv_mblnr TYPE mseg-mblnr
                iv_zeile TYPE mseg-zeile
                iv_matnr TYPE mseg-matnr
                iv_menge TYPE mseg-menge
                iv_budat TYPE mkpf-budat
                iv_bwart TYPE mseg-bwart DEFAULT '101'
                iv_shkzg TYPE mseg-shkzg DEFAULT 'S'
                iv_sgtxt TYPE mseg-sgtxt OPTIONAL.
    CLASS-METHODS longest_material
      RETURNING VALUE(rv_matnr) TYPE matnr.

  PRIVATE SECTION.
    CLASS-DATA gv_counter TYPE konv-zaehk.
ENDCLASS.



CLASS zcl_od_fixture IMPLEMENTATION.
  METHOD clear.
    CLEAR gv_counter.
    DELETE FROM vbak.
    DELETE FROM vbap.
    DELETE FROM vbuk.
    DELETE FROM vbup.
    DELETE FROM konv.
    DELETE FROM mkpf.
    DELETE FROM mseg.
  ENDMETHOD.

  METHOD add_order.
    DATA ls_vbak TYPE vbak.
    DATA ls_vbuk TYPE vbuk.

    ls_vbak-vbeln = iv_vbeln.
    ls_vbak-kunnr = iv_kunnr.
    ls_vbak-knumv = iv_vbeln.
    INSERT vbak FROM ls_vbak.
    ls_vbuk-vbeln = iv_vbeln.
    ls_vbuk-gbstk = iv_gbstk.
    INSERT vbuk FROM ls_vbuk.
  ENDMETHOD.

  METHOD add_item.
    DATA ls_vbap TYPE vbap.
    DATA ls_vbup TYPE vbup.

    ls_vbap-vbeln = iv_vbeln.
    ls_vbap-posnr = iv_posnr.
    INSERT vbap FROM ls_vbap.
    ls_vbup-vbeln = iv_vbeln.
    ls_vbup-posnr = iv_posnr.
    ls_vbup-lfsta = iv_lfsta.
    INSERT vbup FROM ls_vbup.
  ENDMETHOD.

  METHOD add_condition.
    DATA ls_konv TYPE konv.

    gv_counter = gv_counter + 1.
    ls_konv-knumv = iv_vbeln.
    ls_konv-kposn = iv_posnr.
    ls_konv-stunr = '010'.
    ls_konv-zaehk = gv_counter.
    ls_konv-kschl = iv_kschl.
    ls_konv-kwert = iv_kwert.
    INSERT konv FROM ls_konv.
  ENDMETHOD.

  METHOD add_receipt.
    DATA ls_mkpf TYPE mkpf.
    DATA ls_mseg TYPE mseg.

    ls_mkpf-mblnr = iv_mblnr.
    ls_mkpf-mjahr = iv_budat(4).
    ls_mkpf-budat = iv_budat.
    INSERT mkpf FROM ls_mkpf.
    ls_mseg-mblnr = iv_mblnr.
    ls_mseg-mjahr = iv_budat(4).
    ls_mseg-zeile = iv_zeile.
    ls_mseg-bwart = iv_bwart.
    ls_mseg-matnr = iv_matnr.
    ls_mseg-werks = '1000'.
    ls_mseg-shkzg = iv_shkzg.
    ls_mseg-menge = iv_menge.
    ls_mseg-meins = 'ST'.
    ls_mseg-sgtxt = iv_sgtxt.
    INSERT mseg FROM ls_mseg.
  ENDMETHOD.

  METHOD longest_material.
    rv_matnr = 'PUMP-HOUSING-0042A'.
  ENDMETHOD.
ENDCLASS.
