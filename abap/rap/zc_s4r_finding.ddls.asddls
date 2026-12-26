@AccessControl.authorizationCheck: #NOT_REQUIRED
@EndUserText.label: 'S/4HANA finding, for the worklist'
@UI.headerInfo: { typeName: 'Finding', typeNamePlural: 'Findings', title: { value: 'ObjectName' } }
define root view entity ZC_S4R_FINDING
  provider contract transactional_query
  as projection on ZR_S4R_FINDING
{
      @UI.facet: [ { purpose: #STANDARD, type: #IDENTIFICATION_REFERENCE, label: 'Finding', position: 10 } ]
  key FindingUuid,
      Fingerprint,
      @UI: { lineItem: [ { position: 20 } ], selectionField: [ { position: 20 } ], identification: [ { position: 20 } ] }
      RuleId,
      @UI: { lineItem: [ { position: 30 } ], selectionField: [ { position: 30 } ], identification: [ { position: 30 } ] }
      Effect,
      @UI.identification: [ { position: 40 } ]
      ObjectType,
      @UI: { lineItem: [ { position: 10 } ], selectionField: [ { position: 10 } ], identification: [ { position: 10 } ] }
      ObjectName,
      @UI: { lineItem: [ { position: 15 } ], identification: [ { position: 15 } ] }
      LineNumber,
      @UI: { lineItem: [ { position: 40 } ], identification: [ { position: 50 } ] }
      MessageText,
      @UI: { lineItem: [ { position: 50 },
                         { type: #FOR_ACTION, dataAction: 'startWork', label: 'Start work' },
                         { type: #FOR_ACTION, dataAction: 'resolve', label: 'Mark as resolved' },
                         { type: #FOR_ACTION, dataAction: 'acceptRisk', label: 'Accept with a reason' },
                         { type: #FOR_ACTION, dataAction: 'reopen', label: 'Open again' } ],
             selectionField: [ { position: 40 } ],
             identification: [ { position: 60 } ] }
      Status,
      @UI: { lineItem: [ { position: 60 } ], identification: [ { position: 70 } ] }
      Assignee,
      @UI.identification: [ { position: 80 } ]
      Reason,
      CreatedBy,
      CreatedAt,
      LastChangedBy,
      LastChangedAt,
      LocalLastChangedAt
}
