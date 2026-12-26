@AccessControl.authorizationCheck: #NOT_REQUIRED   //@ view-not-redirected wrong-result
@EndUserText.label: 'Goods movements per plant'
define view entity ZH27_STOCK_MOVEMENTS
  as select from mseg as item
    inner join   mkpf as head on  head.mblnr = item.mblnr
                              and head.mjahr = item.mjahr
{
  key item.matnr as Material,
  key item.werks as Plant,
      head.budat as PostingDate,
      item.menge as Quantity
}
