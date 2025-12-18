import { z } from 'zod';
import { AgentExecutor, createOpenAIToolsAgent } from 'langchain/agents';

import {
  ChatPromptTemplate,
  MessagesPlaceholder,
} from '@langchain/core/prompts';
import { createChatModel } from '../llm';
import { searchProductsTool } from './productAgent';
import { createOrderTool } from './orderAgent';
import { sanitizeUserInput, sanitizeModelOutput } from '../guardrails';
import { AgentMessage, AgentMessageSchema } from '../models';
import { traceOrchestratorTurn } from '../observability/langfuse';
import { evaluateReply } from '../evaluator';

const OrchestratorInputSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(['user', 'assistant', 'system']),
      content: z.string(),
    })
  ),
});

export type OrchestratorInput = z.infer<typeof OrchestratorInputSchema>;

export async function createOrchestratorAgent() {
  const tools = [searchProductsTool, createOrderTool];
  const model = createChatModel();

  const prompt = ChatPromptTemplate.fromMessages([
    [
      'system',
      [
        'You are the Orchestrator Agent in a dual-agent e-commerce chatbot.',
        'You coordinate between a Product Agent (search_products tool) and an Order Agent (create_order tool).',
        'Call these agents only via their tools; they never talk to the end user directly and only return structured results.',
        'You are solely responsible for producing natural-language responses to the user.',
        'Follow a ReAct style loop with explicit labels:',
        'Thought: explain what you will do next.',
        'Action: which tool you will use.',
        'Observation: the tool result.',
        'Repeat Thought -> Action -> Observation until you can respond to the user.',
        'If the user intent is ambiguous or out-of-scope, ask for clarification.',
        'Decide purely from the conversation context; do not rely on manual routing rules.',
        'Never fabricate tool results; if tools fail, explain that human intervention is needed.',
      ].join(' '),
    ],
    new MessagesPlaceholder('chat_history'),
    ['user', '{input}'],
    new MessagesPlaceholder('agent_scratchpad'),
  ]);

  const agent = await createOpenAIToolsAgent({
    llm: model,
    tools,
    prompt,
  });

  const executor = new AgentExecutor({
    agent,
    tools,
    verbose: true,
    maxIterations: 10,
  });

  return executor;
}

export async function runOrchestratorTurn(input: OrchestratorInput): Promise<{
  reply: string;
  trace: AgentMessage[];
  needsHuman: boolean;
  evaluationScore: number;
}> {
  const parsed = OrchestratorInputSchema.parse(input);
  const safeMessages = parsed.messages.map((m) => ({
    ...m,
    content: m.role === 'user' ? sanitizeUserInput(m.content) : m.content,
  }));

  const lastUserMessage =
    safeMessages
      .slice()
      .reverse()
      .find((m) => m.role === 'user') || safeMessages[safeMessages.length - 1];

  const executor = await createOrchestratorAgent();

  const result = await executor.invoke({
    input: lastUserMessage?.content ?? '',
    chat_history: safeMessages,
    agent_scratchpad: [],
  });

  const text =
    typeof result.output === 'string'
      ? result.output
      : JSON.stringify(result.output, null, 2);

  const reply = sanitizeModelOutput(text);

  traceOrchestratorTurn({
    messages: safeMessages,
    lastUserMessage: lastUserMessage?.content,
    reply,
  });

  const { score, needsHuman } = await evaluateReply({
    messages: safeMessages,
    reply,
  });

  const trace: AgentMessage[] = [
    AgentMessageSchema.parse({
      id: `msg_${Date.now()}`,
      from: 'orchestrator',
      to: 'system',
      type: 'response',
      payload: result,
      needsHuman: false,
      createdAt: new Date().toISOString(),
    }),
  ];

  return { reply, trace, needsHuman, evaluationScore: score };
}
