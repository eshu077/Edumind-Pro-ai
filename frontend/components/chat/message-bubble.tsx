"use client";

import { useState } from "react";
import { Check, Copy, Volume2, VolumeX } from "lucide-react";
import { MarkdownRenderer } from "./markdown-renderer";
import type { ChatMessage } from "@/lib/chat-api";

export function MessageBubble({ message }: { message: ChatMessage }) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function handleSpeak() {
    if (!("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const plain = message.content.replace(/```[\s\S]*?```/g, " code block ").replace(/[#*`_>[\]()-]/g, " ").replace(/\s+/g, " ");
    const utterance = new SpeechSynthesisUtterance(plain);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] whitespace-pre-wrap rounded-lg bg-muted px-4 py-2.5 text-sm">{message.content}</div>
      </div>
    );
  }

  return (
    <div className="group">
      <div className="text-[15px] leading-relaxed">
        <MarkdownRenderer content={message.content || "…"} />
      </div>

      {message.sources && message.sources.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {message.sources.map((s, i) => {
            const label = (
              <>
                <span className="text-accent">[{i + 1}]</span> <span className="truncate">{s.title}</span>
              </>
            );
            const cls = "flex max-w-[16rem] items-center gap-1.5 rounded-md border border-border px-2 py-1 font-mono text-[11px] text-subtle";
            return s.url ? (
              <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className={cls + " hover:border-accent hover:text-foreground"}>
                {label}
              </a>
            ) : (
              <span key={i} className={cls}>
                {label}
              </span>
            );
          })}
        </div>
      )}

      {message.content && (
        <div className="mt-2 flex items-center gap-4 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          <button onClick={handleCopy} className="flex items-center gap-1.5 text-xs text-subtle hover:text-foreground">
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
          <button onClick={handleSpeak} className="flex items-center gap-1.5 text-xs text-subtle hover:text-foreground">
            {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {speaking ? "Stop" : "Listen"}
          </button>
        </div>
      )}
    </div>
  );
}
