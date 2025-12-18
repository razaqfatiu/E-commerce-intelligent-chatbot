"use client";

import React, { useState } from "react";

type ChatMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

export default function HomePage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(true);

  const sendMessage = async () => {
    if (!active) return;
    if (!input.trim()) return;
    const nextMessages = [...messages, { role: "user" as const, content: input }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages })
      });
      const data = await res.json();
      if (data?.reply) {
        let replyText: string = data.reply;
        if (data.needsHuman) {
          replyText += " [Note: this answer was flagged for human intervention.]";
        }
        setMessages([
          ...nextMessages,
          { role: "assistant" as const, content: replyText }
        ]);
      }
    } catch (e) {
      console.error(e);
      setMessages([
        ...nextMessages,
        {
          role: "assistant" as const,
          content: "Sorry, something went wrong while contacting the chatbot API."
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const leaveChat = () => {
    if (!active) return;
    const exitMessage = { role: "user" as const, content: "exit" };
    const botMessage = {
      role: "assistant" as const,
      content: "Chat ended. Refresh the page to start a new session."
    };
    setMessages([...messages, exitMessage, botMessage]);
    setInput("");
    setActive(false);
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f5f5f7",
        padding: 24
      }}
    >
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 16
          }}
        >
          <div>
            <h1 style={{ margin: 0 }}>E-commerce Intelligent Chatbot</h1>
            <p style={{ margin: 0, color: "#666", fontSize: 14 }}>
              Ask about products or place an order. Your conversations are powered by RAG +
              tools.
            </p>
          </div>
          <a href="/orders">
            <button
              type="button"
              style={{
                padding: "8px 14px",
                borderRadius: 999,
                border: "1px solid #ccc",
                background: "#fff",
                cursor: "pointer"
              }}
            >
              View Orders
            </button>
          </a>
        </header>
        <div
          style={{
            borderRadius: 12,
            padding: 16,
            minHeight: 300,
            marginBottom: 16,
            background: "#ffffff",
            boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
            maxHeight: "60vh",
            overflowY: "auto"
          }}
        >
          {messages.length === 0 && !loading && (
            <p style={{ color: "#777", fontSize: 14 }}>
              Start by asking something like{" "}
              <em>"Show me 4K TVs under $600."</em>
            </p>
          )}
          {messages.map((m, idx) => {
            const isUser = m.role === "user";
            return (
              <div
                key={idx}
                style={{
                  display: "flex",
                  justifyContent: isUser ? "flex-end" : "flex-start",
                  marginBottom: 8
                }}
              >
                <div
                  style={{
                    maxWidth: "80%",
                    padding: "8px 12px",
                    borderRadius: 12,
                    background: isUser ? "#2563eb" : "#f3f4f6",
                    color: isUser ? "#ffffff" : "#111827",
                    fontSize: 14,
                    whiteSpace: "pre-wrap"
                  }}
                >
                  <div
                    style={{
                      fontWeight: 600,
                      marginBottom: 2,
                      fontSize: 12,
                      opacity: 0.8
                    }}
                  >
                    {isUser ? "You" : "Bot"}
                  </div>
                  {m.content}
                </div>
              </div>
            );
          })}
          {loading && <div style={{ color: "#666" }}>Thinking...</div>}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") sendMessage();
            }}
            style={{
              flex: 1,
              padding: 10,
              borderRadius: 999,
              border: "1px solid #d1d5db",
              fontSize: 14
            }}
            placeholder="Ask about products or place an order..."
          />
          <button
            onClick={sendMessage}
            disabled={loading || !active}
            style={{
              padding: "10px 16px",
              borderRadius: 999,
              border: "none",
              fontSize: 14,
              cursor: loading || !active ? "not-allowed" : "pointer",
              background: loading || !active ? "#9ca3af" : "#2563eb",
              color: "#ffffff"
            }}
          >
            Send
          </button>
          <button
            onClick={leaveChat}
            disabled={!active}
            style={{
              padding: "10px 16px",
              borderRadius: 999,
              border: "1px solid #d1d5db",
              fontSize: 14,
              cursor: !active ? "not-allowed" : "pointer",
              background: "#ffffff"
            }}
          >
            Leave chat
          </button>
        </div>
      </div>
    </main>
  );
}
