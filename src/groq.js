export class GroqService {
  constructor(apiKey = "") {
    this.apiKey = apiKey;
    this.baseUrl = "https://api.groq.com/openai/v1";
  }

  setApiKey(key) {
    this.apiKey = key;
  }

  async getModels() {
    if (!this.apiKey) {
      throw new Error("API key not set");
    }

    const response = await fetch(`${this.baseUrl}/models`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const detail = await this.safeReadErrorDetail(response);
      throw new Error(`Failed to fetch models (${response.status}): ${detail}`);
    }

    const data = await response.json().catch(() => ({}));
    
    // Filter to only chat models and format them
    const chatModels = (data.data || [])
      .filter(m => m.id && !m.id.includes("whisper"))
      .map(m => ({ name: m.id, id: m.id }));
    
    return chatModels;
  }

  async chat(model, messages, onChunk) {
    if (!this.apiKey) {
      throw new Error("API key not set. Please add your Groq API key in the Models tab.");
    }

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
      }),
    });

    if (!response.ok) {
      const detail = await this.safeReadErrorDetail(response);
      throw new Error(`Groq API error (${response.status}): ${detail}`);
    }

    if (!response.body) {
      return this.chatNonStream(model, messages, onChunk);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullText = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed === "data: [DONE]") continue;
        if (!trimmed.startsWith("data: ")) continue;

        try {
          const json = JSON.parse(trimmed.slice(6));
          const content = json?.choices?.[0]?.delta?.content;
          if (typeof content === "string" && content.length) {
            fullText += content;
            if (onChunk) onChunk(content, fullText);
          }
        } catch {}
      }
    }

    return fullText;
  }

  async chatNonStream(model, messages, onChunk) {
    if (!this.apiKey) {
      throw new Error("API key not set");
    }

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
      }),
    });

    if (!response.ok) {
      const detail = await this.safeReadErrorDetail(response);
      throw new Error(`Groq API error (${response.status}): ${detail}`);
    }

    const data = await response.json().catch(() => ({}));
    const content = data?.choices?.[0]?.message?.content;
    const fullText = typeof content === "string" ? content : "";

    if (onChunk && fullText) {
      onChunk(fullText, fullText);
    }

    return fullText;
  }

  async safeReadErrorDetail(response) {
    try {
      const data = await response.json();
      if (data?.error?.message) return data.error.message;
      return JSON.stringify(data);
    } catch {
      return response.statusText || "Unknown error";
    }
  }
}

