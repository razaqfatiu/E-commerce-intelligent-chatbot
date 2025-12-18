// "use client";

import React from "react";
import "./globals.css";

export const metadata = {
  title: "E-commerce Intelligent Chatbot",
  description: "Conversational commerce demo with RAG and order agent"
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

