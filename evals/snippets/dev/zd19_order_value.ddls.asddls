@AbapCatalog.sqlViewName: 'ZD19V'   //@ view-not-redirected wrong-result
@EndUserText.label: 'Order values'
define view zd19_order_value as select from vbak as h
  inner join konv as k on k.knumv = h.knumv
{
  key h.vbeln,
  key k.kposn,
  k.kwert
}
