import { all, direct, E, first, is, literal, S, upper, type ExpressionNode, type StatementNode } from "../abap/nodes.js";
import { constantValue } from "../abap/sql.js";
import { transactionFact } from "../catalog.js";
import { at, eachStatement, type Rule } from "./rule.js";

/** The operand that holds the transaction code, if the statement calls one. */
function codeOperand(st: StatementNode): ExpressionNode | undefined {
  if (is(st, S.CallTransaction)) return direct(st, E.Source);
  if (is(st, S.Leave) && /^LEAVE TO TRANSACTION /.test(upper(st))) return direct(st, E.Source);
  if (is(st, S.CallFunction) && /^CALL FUNCTION 'ABAP4_CALL_TRANSACTION'/.test(upper(st))) {
    const parameter = all(st, E.FunctionExportingParameter).find((x) => upper(x).startsWith("TCODE "));
    return parameter === undefined ? undefined : first(parameter, E.Source);
  }
  return undefined;
}

export const replacedTransactions: Rule = {
  id: "replaced-transactions",
  title: "Calls of transactions that were redirected, replaced or removed",
  about:
    "The transactions for customers and suppliers lead to transaction BP. The MB transactions for goods movements still exist, are not to be used by custom code and work with the old lock concept. Transactions of the former credit management are gone; about VKM1 and VKM4 the pages disagree, so these count as replaced. A call with a batch input table was recorded for other screens and cannot be expected to work.",
  leavesAlone: "Transaction codes in other literals, for example in a message or a comparison with SY-TCODE. A code in a variable cannot be judged.",
  sources: ["partner", "goodsMovement", "credit", "kbaBlockedDocuments"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      const operand = codeOperand(st);
      if (operand === undefined) return undefined;
      const text = operand.concatTokens();
      const code = (literal(text) ?? constantValue(text, p.scope))?.trim().toUpperCase();
      const fact = code === undefined ? undefined : transactionFact(code);
      if (code === undefined || fact === undefined) return undefined;
      const batch = / USING /.test(upper(st)) || /USING_TAB/.test(upper(st));
      const what = {
        redirected: `Calls ${code}, which leads to transaction BP.`,
        replaced: `Calls ${code}, which custom code should no longer use.`,
        gone: `Calls ${code}, which is not available any more.`,
      }[fact.kind];
      return {
        ...at(p, st, operand.getFirstToken()),
        effect: fact.kind === "gone" ? "fails" : "changed",
        effort: batch ? "large" : "medium",
        message: batch ? `${what} The batch input was recorded for other screens.` : what,
        advice: fact.advice,
        subjects: [code],
        noFix: "The replacement takes other parameters.",
      };
    }),
};
