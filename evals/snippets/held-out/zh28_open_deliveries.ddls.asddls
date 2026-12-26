@AbapCatalog.sqlViewName: 'ZH28V'   //@ view-not-redirected wrong-result
@EndUserText.label: 'Open deliveries'
define view ZH28_OPEN_DELIVERIES
  as select from likp
    left outer join vbuk on vbuk.vbeln = likp.vbeln
{
  key likp.vbeln,
      vbuk.wbstk
}
where vbuk.wbstk <> 'C'
