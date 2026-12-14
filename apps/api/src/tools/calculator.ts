import { z } from "zod";
import type { ToolDefinition } from "./tool-types.js";

const calculatorInputSchema = z.object({
  expression: z.string().trim().min(1).max(256)
}).strict();

export const calculatorTool: ToolDefinition<typeof calculatorInputSchema> = {
  name: "calculator",
  description: "Evaluate a basic arithmetic expression with parentheses, powers, and percentages.",
  inputSchema: calculatorInputSchema,
  permission: "read-only",
  execute: ({ expression }) => ({ expression, result: calculateExpression(expression) }),
  summarize: (result) => `Calculated ${String((result as { result: number }).result)}.`
};

export function calculateExpression(expression: string): number {
  const tokens = tokenize(expression);
  let position = 0;
  let nesting = 0;

  const peek = () => tokens[position];
  const peekOperator = () => {
    const token = peek();
    return token?.kind === "operator" ? token.value : undefined;
  };
  const take = () => tokens[position++];
  const parsePrimary = (): number => {
    const token = take();
    if (!token) throw new Error("Expected a number");
    if (token.kind === "number") return token.value;
    if (token.value !== "(") throw new Error("Expected a number or opening parenthesis");
    nesting += 1;
    if (nesting > 32) throw new Error("Expression is too deeply nested");
    const value = parseExpression();
    if (take()?.value !== ")") throw new Error("Missing closing parenthesis");
    nesting -= 1;
    return value;
  };
  const parsePower = (): number => {
    const base = parsePrimary();
    if (peekOperator() === "^") {
      take();
      return checked(Math.pow(base, parseUnary()));
    }
    return base;
  };
  const parseUnary = (): number => {
    if (peekOperator() === "+") { take(); return parseUnary(); }
    if (peekOperator() === "-") { take(); return checked(-parseUnary()); }
    return parsePower();
  };
  const parseTerm = (): number => {
    let value = parseUnary();
    while (["*", "/", "%"].includes(peekOperator() ?? "")) {
      const operator = take()?.value;
      const right = parseUnary();
      if ((operator === "/" || operator === "%") && right === 0) throw new Error("Division by zero");
      value = checked(operator === "*" ? value * right : operator === "/" ? value / right : value % right);
    }
    return value;
  };
  const parseExpression = (): number => {
    let value = parseTerm();
    while (["+", "-"].includes(peekOperator() ?? "")) {
      const operator = take()?.value;
      const right = parseTerm();
      value = checked(operator === "+" ? value + right : value - right);
    }
    return value;
  };

  const result = parseExpression();
  if (position !== tokens.length) throw new Error("Unexpected token in expression");
  return result;
}

type Token = { kind: "number"; value: number } | { kind: "operator"; value: string };

function tokenize(expression: string): Token[] {
  const tokens: Token[] = [];
  const matcher = /\s*(?:(\d+(?:\.\d*)?|\.\d+)|([()+\-*/%^]))/gy;
  let position = 0;
  while (position < expression.length) {
    if (!expression.slice(position).trim()) break;
    matcher.lastIndex = position;
    const match = matcher.exec(expression);
    if (!match) throw new Error("Expression contains an unsupported character");
    if (match[1] !== undefined) tokens.push({ kind: "number", value: Number(match[1]) });
    else tokens.push({ kind: "operator", value: match[2]! });
    position = matcher.lastIndex;
    if (tokens.length > 128) throw new Error("Expression has too many parts");
  }
  if (tokens.length === 0) throw new Error("Expression is empty");
  return tokens;
}

function checked(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) > 1e15) throw new Error("Result is outside the supported range");
  return value;
}
