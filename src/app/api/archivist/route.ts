import { NextRequest, NextResponse } from "next/server";
import { runAppAi } from "@/lib/app-ai";
import { ALL_QUESTIONS } from "@/lib/questions";

export async function POST(req: NextRequest) {
  let body: { questionId?: unknown };
  try {
    body = (await req.json()) as { questionId?: unknown };
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request." }, { status: 400 });
  }

  const questionId = typeof body.questionId === "string" ? body.questionId.trim() : "";
  const question = ALL_QUESTIONS.find((q) => q.id === questionId);
  if (!question) {
    return NextResponse.json({ ok: false, message: "Question not found." }, { status: 404 });
  }

  const correctAnswer = question.options[question.correctIndex] ?? "";
  const input = [
    `Era: ${question.era}`,
    `Topic: ${question.focus}`,
    `Question: ${question.prompt}`,
    `Correct Answer: ${correctAnswer}`,
    `Historical Note: ${question.explanation}`,
  ].join("\n");

  const result = await runAppAi({
    operation: "summarize",
    input,
    instructions:
      "Write a lively 2-3 sentence 'Archivist's Deeper Note' explaining why this event or figure matters in the broader Western tradition, connecting it to a later legacy or surprising historical detail. Plain text only, no markdown headings.",
    maxOutputTokens: 160,
    idempotencyKey: `archivist:${question.id}`,
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, code: result.code, message: result.message },
      { status: result.status },
    );
  }

  return NextResponse.json({
    ok: true,
    note: result.output.trim(),
  });
}
