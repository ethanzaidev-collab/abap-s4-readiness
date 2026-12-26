import { conditionVakey, konvRead, konvWrite, statusTables } from "./sales.js";
import { databaseHints, nativeSql, poolClusterContainer, viewNotRedirected } from "./database.js";
import { fiIndexWrite, materialLedgerTables } from "./finance.js";
import { implicitOrder } from "./order.js";
import { materialDocumentRead, materialDocumentWrite } from "./inventory.js";
import { materialNumberLength } from "./material.js";
import { replacedTransactions } from "./transactions.js";
import type { Rule } from "./rule.js";

export const RULES: readonly Rule[] = [
  konvRead,
  konvWrite,
  statusTables,
  conditionVakey,
  materialNumberLength,
  materialDocumentWrite,
  materialDocumentRead,
  fiIndexWrite,
  materialLedgerTables,
  replacedTransactions,
  implicitOrder,
  nativeSql,
  viewNotRedirected,
  poolClusterContainer,
  databaseHints,
];

export const RULE_BY_ID: ReadonlyMap<string, Rule> = new Map(RULES.map((r) => [r.id, r]));
