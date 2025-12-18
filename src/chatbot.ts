import readline from 'readline';
import { runOrchestratorTurn } from './agents/orchestrator';

type ChatMessage = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let turn = 0;
  const maxTurns = 50;
  let emptyCount = 0;
  const maxEmpty = 3;
  let flaggedInRow = 0;
  const maxFlaggedInRow = 3;

  const messages: ChatMessage[] = [
    {
      role: 'system',
      content:
        'You are an intelligent e-commerce chatbot that can answer product questions and place orders.',
    },
  ];

  const ask = (question: string) =>
    new Promise<string>((resolve) => rl.question(question, resolve));

  // eslint-disable-next-line no-console
  console.log("E-commerce chatbot ready. Type 'exit' to quit.\n");

  // eslint-disable-next-line no-constant-condition
  while (true) {
    if (turn >= maxTurns) {
      // eslint-disable-next-line no-console
      console.log("Reached maximum number of turns. Ending session.");
      break;
    }

    const input = await ask('You: ');
    if (!input || !input.trim()) {
      emptyCount += 1;
      if (emptyCount >= maxEmpty) {
        // eslint-disable-next-line no-console
        console.log(
          'No input detected multiple times. Ending session due to inactivity.'
        );
        break;
      }
      continue;
    }

    emptyCount = 0;

    if (input.toLowerCase() === 'exit') {
      break;
    }

    messages.push({ role: 'user', content: input });
    const { reply, needsHuman, evaluationScore } = await runOrchestratorTurn({
      messages,
    });
    messages.push({ role: 'assistant', content: reply });
    turn += 1;

    // eslint-disable-next-line no-console
    console.log(`Bot: ${reply}`);
    if (needsHuman) {
      flaggedInRow += 1;
      // eslint-disable-next-line no-console
      console.log(
        `(Note: this answer was flagged for human intervention; evaluation score ${evaluationScore}/10.)`
      );
      if (flaggedInRow >= maxFlaggedInRow) {
        // eslint-disable-next-line no-console
        console.log(
          'Multiple answers were flagged for human intervention. Ending session.'
        );
        break;
      }
    } else {
      flaggedInRow = 0;
    }
    // eslint-disable-next-line no-console
    console.log();
  }

  rl.close();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Chatbot crashed', err);
  process.exit(1);
});
