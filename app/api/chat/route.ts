import { NextRequest, NextResponse } from "next/server";
import { runOrchestratorTurn } from "../../../src/agents/orchestrator";

type ChatMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const messages = (body?.messages || []) as ChatMessage[];
    const { reply, needsHuman, evaluationScore } = await runOrchestratorTurn({
      messages
    });
    return NextResponse.json({ reply, needsHuman, evaluationScore });
  } catch (err: any) {
    // eslint-disable-next-line no-console
    console.error("Chat API error", err);
    return NextResponse.json(
      { error: "Chat API failed. Please try again later." },
      { status: 500 }
    );
  }
}
