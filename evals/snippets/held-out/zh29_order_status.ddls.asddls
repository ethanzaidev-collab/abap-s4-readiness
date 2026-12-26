@AccessControl.authorizationCheck: #NOT_REQUIRED
@EndUserText.label: 'Order status, replaces a read of VBUK'
define view entity ZH29_ORDER_STATUS
  as select from vbak
{
  key vbeln as SalesOrder,
      gbstk as OverallStatus
}
