@AccessControl.authorizationCheck: #NOT_REQUIRED
@EndUserText.label: 'S/4HANA finding'
define root view entity ZR_S4R_FINDING
  as select from zs4r_finding
{
  key finding_uuid          as FindingUuid,
      fingerprint           as Fingerprint,
      rule_id               as RuleId,
      effect                as Effect,
      object_type           as ObjectType,
      object_name           as ObjectName,
      line_number           as LineNumber,
      message_text          as MessageText,
      status                as Status,
      assignee              as Assignee,
      reason                as Reason,
      @Semantics.user.createdBy: true
      created_by            as CreatedBy,
      @Semantics.systemDateTime.createdAt: true
      created_at            as CreatedAt,
      @Semantics.user.lastChangedBy: true
      last_changed_by       as LastChangedBy,
      @Semantics.systemDateTime.lastChangedAt: true
      last_changed_at       as LastChangedAt,
      @Semantics.systemDateTime.localInstanceLastChangedAt: true
      local_last_changed_at as LocalLastChangedAt
}
