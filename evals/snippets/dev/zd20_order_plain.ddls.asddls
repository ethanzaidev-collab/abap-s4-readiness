@AbapCatalog.sqlViewName: 'ZD20V'
@EndUserText.label: 'Orders, konv is only mentioned here'
define view zd20_order_plain as select from vbak as h
  inner join vbap as i on i.vbeln = h.vbeln
{
  key h.vbeln,
  key i.posnr,
  i.netwr as konv
}
