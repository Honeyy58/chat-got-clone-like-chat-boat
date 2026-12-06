import { createOpenAI, openai } from "@ai-sdk/openai";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { NextResponse } from "next/server";
import {
  applyActorCookies,
  buildActorSetCookieHeader,
  resolveActor,
} from "@/lib/actor";
import {
  databaseErrorResponse,
  ensureChatAndPersistUserMessage,
  persistAssistantMessage,
} from "@/lib/chat-store";

export const maxDuration = 30;

function getProviderErrorMessage(error: unknown, provider: "Groq" | "OpenAI") {
  const statusCode =
    typeof error === "object" && error !== null && "statusCode" in error
      ? error.statusCode
      : undefined;

  if (statusCode === 401 || statusCode === 403) {
    return `${provider} rejected the API key. Check that the key is valid for ${provider}.`;
  }
  if (statusCode === 429) {
    return `${provider} rate limit reached. Check your account limits and try again.`;
  }
  if (statusCode === 404) {
    return `${provider} could not find the configured model. Check that the model is available to your account.`;
  }
  if (typeof statusCode === "number") {
    return `${provider} request failed with HTTP ${statusCode}. Check your API access and provider status.`;
  }

  return `${provider} could not generate a response. Check the API key, account limits, and model access.`;
}

export async function POST(req: Request) {
  const groqApiKey = process.env.GROQ_API_KEY;
  const openaiApiKey = process.env.OPENAI_API_KEY;
  const isGroq =
    Boolean(groqApiKey) || openaiApiKey?.startsWith("gsk_") === true;
  const apiKey = isGroq ? groqApiKey ?? openaiApiKey : openaiApiKey;

  if (!apiKey) {
    return NextResponse.json(
      { error: "Configure OPENAI_API_KEY or GROQ_API_KEY in .env." },
      { status: 500 }
    );
  }

  let body: {
    id?: string;
    chatId?: string;
    messages?: UIMessage[];
    trigger?: string;
  };
  try {
    body = (await req.json()) as {
      id?: string;
      chatId?: string;
      messages?: UIMessage[];
      trigger?: string;
    };
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.messages)) {
    return NextResponse.json(
      { error: "Request body must include a messages array." },
      { status: 400 }
    );
  }

  const chatId =
    typeof body.chatId === "string" && body.chatId.trim()
      ? body.chatId.trim()
      : typeof body.id === "string" && body.id.trim()
        ? body.id.trim()
        : undefined;

  let resolution: Awaited<ReturnType<typeof resolveActor>> | null = null;
  const canPersist = Boolean(chatId && process.env.DATABASE_URL);

  if (canPersist && chatId) {
    try {
      resolution = await resolveActor();
      await ensureChatAndPersistUserMessage({
        actor: resolution.actor,
        chatId,
        uiMessages: body.messages,
        trigger: body.trigger,
      });
    } catch (error) {
      const res = databaseErrorResponse(error);
      return resolution ? applyActorCookies(res, resolution) : res;
    }
  }

  const result = streamText({
    model: isGroq
      ? createOpenAI({
          apiKey,
          baseURL: "https://api.groq.com/openai/v1",
          name: "groq",
        }).chat("openai/gpt-oss-20b")
      : openai("gpt-4o-mini"),
    system:
      "You are a helpful, concise, and accurate assistant. Use Markdown and fenced code blocks with language identifiers when helpful.",
    messages: await convertToModelMessages(body.messages),
    abortSignal: req.signal,
  });

  const streamResponse = result.toUIMessageStreamResponse({
    originalMessages: body.messages,
    generateMessageId: () => crypto.randomUUID(),
    onEnd: async ({ responseMessage }) => {
      if (canPersist && chatId && resolution) {
        try {
          await persistAssistantMessage(
            resolution.actor,
            chatId,
            responseMessage
          );
        } catch (error) {
          console.error("Failed to persist assistant message:", error);
        }
      }
    },
    onError: (error) =>
      getProviderErrorMessage(error, isGroq ? "Groq" : "OpenAI"),
  });

  if (resolution) {
    const cookieHeader = buildActorSetCookieHeader(resolution);
    if (cookieHeader) {
      streamResponse.headers.append("Set-Cookie", cookieHeader);
    }
  }

  return streamResponse;
}
