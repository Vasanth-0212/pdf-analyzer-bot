"use client";

import { useState, useRef } from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function sendMessage() {
    if (!input.trim() || loading) return;

    const userMessage: Message = { role: "user", content: input };
    setMessages((prev) => [...prev, userMessage]);

    setInput("");
    setLoading(true);

    const assistantMessage: Message = { role: "assistant", content: "" };
    setMessages((prev) => [...prev, assistantMessage]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("http://127.0.0.1:8000/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ question: userMessage.content }),
        signal: controller.signal,
      });

      if (!res.body) throw new Error("No response body");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      let done = false;
      let accumulated = "";

      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;

        const chunk = decoder.decode(value || new Uint8Array());
        accumulated += chunk;

        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: accumulated,
          };
          return updated;
        });
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name !== "AbortError") {
        console.error(err);
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }

  function stopStreaming() {
    abortRef.current?.abort();
    setLoading(false);
  }

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.type === 'application/pdf') {
      setSelectedFile(file);
    } else {
      alert('Please select a PDF file');
    }
  };

  const uploadToDB = async () => {
    if (!selectedFile) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const response = await fetch('http://127.0.0.1:8000/ingest', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        console.log(data);
        alert('File uploaded successfully!');
        setSelectedFile(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      } else {
        alert('Upload failed');
      }
    } catch (error) {
      console.error('Upload error:', error);
      alert('Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#f8fafc] text-slate-900 font-sans">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/70 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="relative flex h-3 w-3">
            <div className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></div>
            <div className="relative inline-flex rounded-full h-3 w-3 bg-indigo-600"></div>
          </div>
          <h1 className="text-sm font-bold tracking-tight uppercase text-slate-500">
            Company Bot <span className="text-indigo-600">Live</span>
          </h1>
        </div>
        <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-100 w-fit shadow-sm">
          {/* Hidden Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            onChange={handleFileSelect}
            className="hidden"
            id="pdf-upload"
          />

          {/* Styled Label / Trigger */}
          <label
            htmlFor="pdf-upload"
            className={`
      flex items-center gap-2 text-[11px] font-black uppercase tracking-widest px-4 py-2 rounded-xl transition-all cursor-pointer
      ${selectedFile
                ? "bg-white text-slate-400 border border-slate-200 hover:text-slate-600"
                : "bg-indigo-600 text-white shadow-lg shadow-indigo-100 hover:bg-indigo-700 active:scale-95"
              }
    `}
          >
            {/* CSS-only Document Icon (Small Rectangle) */}
            <div className={`h-3 w-2.5 border-2 rounded-sm ${selectedFile ? 'border-slate-300' : 'border-white'}`} />
            {selectedFile ? 'Change PDF' : 'Select PDF'}
          </label>

          {/* File Name Display & Action */}
          {selectedFile && (
            <div className="flex items-center gap-3 pl-1 pr-2 animate-in fade-in slide-in-from-left-2 duration-300">
              <div className="flex flex-col">
                <span className="text-[10px] font-bold text-slate-900 truncate max-w-[120px]">
                  {selectedFile.name}
                </span>
                <span className="text-[9px] font-medium text-green-500 uppercase tracking-tight">
                  Ready to sync
                </span>
              </div>

              <button
                onClick={uploadToDB}
                disabled={uploading}
                className="relative overflow-hidden text-[11px] font-black text-white bg-slate-900 px-4 py-2 rounded-xl uppercase tracking-widest hover:bg-black transition-all disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed group shadow-md"
              >
                {uploading ? (
                  <span className="flex items-center gap-2">
                    {/* Simple CSS Spinner */}
                    <div className="h-2 w-2 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Syncing
                  </span>
                ) : (
                  'Sync to DB'
                )}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Messages */}
      <main className="flex-1 overflow-y-auto px-4 py-8 custom-scrollbar">
        <div className="max-w-3xl mx-auto space-y-8">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center pt-20">
              <div className="h-16 w-16 bg-white shadow-xl shadow-indigo-100 rounded-3xl flex items-center justify-center text-2xl mb-6 animate-bounce">
                🤖
              </div>
              <h2 className="text-xl font-bold text-slate-800">
                Company Knowledge Assistant
              </h2>
              <p className="text-slate-400 mt-2 text-sm">
                Ask anything about projects, documents, clients, or internal
                processes.
              </p>
            </div>
          )}

          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex animate-in fade-in slide-in-from-bottom-2 duration-300 ${msg.role === "user" ? "justify-end" : "justify-start"
                }`}
            >
              <div
                className={`relative max-w-[85%] px-6 py-4 rounded-3xl shadow-sm transition-all ${msg.role === "user"
                  ? "bg-indigo-600 text-white rounded-br-none shadow-indigo-200"
                  : "bg-white border border-slate-200 text-slate-700 rounded-bl-none shadow-slate-100"
                  }`}
              >
                <div
                  className={`text-[9px] mb-1 font-black uppercase tracking-[0.2em] ${msg.role === "user" ? "text-indigo-200" : "text-indigo-600"
                    }`}
                >
                  {msg.role === "user" ? "You" : "Company Bot"}
                </div>

                <div className="whitespace-pre-wrap leading-relaxed text-[15px] font-medium">
                  {msg.content}
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* Input */}
      <footer className="p-6 bg-gradient-to-t from-white via-white/90 to-transparent">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-[24px] p-2 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.05)] focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-50 transition-all">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              className="flex-1 bg-transparent border-none outline-none px-4 py-2 text-slate-800 placeholder:text-slate-400 text-sm font-medium"
              placeholder="Ask about company docs, policies, or projects..."
            />

            {!loading ? (
              <button
                onClick={sendMessage}
                disabled={!input.trim()}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white px-6 py-2.5 rounded-full font-bold text-xs transition-all flex items-center gap-2 active:scale-95 shadow-lg shadow-indigo-100"
              >
                Ask ➔
              </button>
            ) : (
              <button
                onClick={stopStreaming}
                className="bg-red-50 hover:bg-red-100 text-red-600 px-6 py-2.5 rounded-full font-bold text-xs border border-red-200 transition-all flex items-center gap-2"
              >
                <div className="h-2 w-2 bg-red-600 rounded-sm" />
                Stop
              </button>
            )}
          </div>

          <div className="mt-4 flex justify-center items-center gap-6 text-[10px] text-slate-400 font-bold uppercase tracking-widest">
            <div className="flex items-center gap-1.5">
              <span className="bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 text-slate-500 italic font-serif">
                Enter
              </span>
              <span>to Ask</span>
            </div>
            <div className="h-1 w-1 bg-slate-300 rounded-full" />
            <span>Streaming Response</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
