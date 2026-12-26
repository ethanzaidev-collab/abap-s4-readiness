"! Fills the tables the way SAP S/4HANA keeps the data, as far as the public
"! documentation describes it. See docs/s4-like-world.md for each assumption.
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
    CLASS-DATA gv_counter TYPE prcd_elements-zaehk.
ENDCLASS.



CLASS zcl_od_fixture IMPLEMENTATION.
  METHOD clear.
    CLEAR gv_counter.
    DELETE FROM vbak.
    DELETE FROM vbap.
    DELETE FROM vbuk.
    DELETE FROM vbup.
    DELETE FROM konv.
    DELETE FROM prcd_elements.
    DELETE FROM mkpf.
    DELETE FROM mseg.
    DELETE FROM matdoc.
  ENDMETHOD.

  METHOD add_order.
    DATA ls_vbak TYPE vbak.
    DATA ls_vbuk TYPE vbuk.

    ls_vbak-vbeln = iv_vbeln.
    ls_vbak-kunnr = iv_kunnr.
    ls_vbak-knumv = iv_vbeln.
    ls_vbak-gbstk = iv_gbstk.
    INSERT vbak FROM ls_vbak.
    " Rows from before the conversion can still be there, new documents get none
    IF iv_old = abap_true.
      ls_vbuk-vbeln = iv_vbeln.
      ls_vbuk-gbstk = iv_gbstk.
      INSERT vbuk FROM ls_vbuk.
    ENDIF.
  ENDMETHOD.

  METHOD add_item.
    DATA ls_vbap TYPE vbap.

    ls_vbap-vbeln = iv_vbeln.
    ls_vbap-posnr = iv_posnr.
    ls_vbap-lfsta = iv_lfsta.
    INSERT vbap FROM ls_vbap.
  ENDMETHOD.

  METHOD add_condition.
    DATA ls_element TYPE prcd_elements.

    gv_counter = gv_counter + 1.
    ls_element-knumv = iv_vbeln.
    ls_element-kposn = iv_posnr.
    ls_element-stunr = '010'.
    ls_element-zaehk = gv_counter.
    ls_element-kschl = iv_kschl.
    ls_element-kwert = iv_kwert.
    INSERT prcd_elements FROM ls_element.
  ENDMETHOD.

  METHOD add_receipt.
    DATA ls_matdoc TYPE matdoc.

    ls_matdoc-mblnr = iv_mblnr.
    ls_matdoc-mjahr = iv_budat(4).
    ls_matdoc-zeile = iv_zeile.
    ls_matdoc-budat = iv_budat.
    ls_matdoc-bwart = iv_bwart.
    ls_matdoc-matnr = iv_matnr.
    ls_matdoc-werks = '1000'.
    ls_matdoc-shkzg = iv_shkzg.
    ls_matdoc-menge = iv_menge.
    ls_matdoc-meins = 'ST'.
    ls_matdoc-sgtxt = iv_sgtxt.
    INSERT matdoc FROM ls_matdoc.
  ENDMETHOD.

  METHOD longest_material.
    rv_matnr = 'PUMP-HOUSING-0042A-STAINLESS-DN50-PN16-L'.
  ENDMETHOD.
ENDCLASS.
