import { GroqService } from "./groq.js";

const groq = new GroqService();
let isProcessing = false;
let settings = { apiKey: "", model: "" };
let currentTheme = "light";

const elements = {
  themeBtn: document.getElementById("themeBtn"),
  sunIcon: document.getElementById("sunIcon"),
  moonIcon: document.getElementById("moonIcon"),
  pasteBtn: document.getElementById("pasteBtn"),
  settingsBtn: document.getElementById("settingsBtn"),

  inputText: document.getElementById("inputText"),
  charCount: document.getElementById("charCount"),

  operationSelect: document.getElementById("operationSelect"),
  generateBtn: document.getElementById("generateBtn"),
  btnText: document.querySelector(".btn-text"),

  outputSection: document.getElementById("outputSection"),
  outputBox: document.getElementById("outputBox"),
  errorBox: document.getElementById("errorBox"),
  copyBtn: document.getElementById("copyBtn"),

  // Settings are now handled in the settings tab
};

document.addEventListener("DOMContentLoaded", async () => {
  setupEventListeners();
  await loadTheme();
  await loadSettingsOnce();
  await restoreOperation();
  applyTextFromQueryParam();
  updateCharCount();
  updateGenerateButton();
});

// Listen for settings changes from the settings tab
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === "local") {
    if (changes.groqApiKey || changes.groqModel) {
      // Update settings when changed in settings tab
      if (changes.groqApiKey) {
        settings.apiKey = changes.groqApiKey.newValue || "";
        if (settings.apiKey) {
          groq.setApiKey(settings.apiKey);
        }
      }
      if (changes.groqModel) {
        settings.model = changes.groqModel.newValue || "";
      }
      updateGenerateButton();
    }
  }
});

function setupEventListeners() {
  elements.themeBtn.addEventListener("click", toggleTheme);

  elements.settingsBtn.addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });

  elements.inputText.addEventListener("input", () => {
    updateCharCount();
    updateGenerateButton();
  });

  elements.pasteBtn.addEventListener("click", async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        elements.inputText.value = text;
        updateCharCount();
        updateGenerateButton();
        elements.inputText.focus();
      }
    } catch {}
  });

  // Controls
  elements.operationSelect.addEventListener("change", async () => {
    await chrome.storage.local.set({
      lastOperation: elements.operationSelect.value,
    });
  });

  elements.generateBtn.addEventListener("click", () => {
    if (!elements.generateBtn.disabled && !isProcessing) {
      if (!settings.apiKey || !settings.model) {
        chrome.runtime.openOptionsPage();
        return;
      }
      handleGeneration();
    }
  });

  // Output Actions
  elements.copyBtn.addEventListener("click", () => {
    const text = elements.outputBox.textContent;
    if (text) {
      navigator.clipboard.writeText(text);

      // Visual feedback
      const originalHtml = elements.copyBtn.innerHTML;
      elements.copyBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>`;
      elements.copyBtn.style.color = "var(--success-color)";

      setTimeout(() => {
        elements.copyBtn.innerHTML = originalHtml;
        elements.copyBtn.style.color = "";
      }, 2000);
    }
  });
}

async function loadTheme() {
  const data = await chrome.storage.local.get("theme");
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  currentTheme = data.theme || (systemDark ? "dark" : "light");
  applyTheme(currentTheme);
}

function toggleTheme() {
  currentTheme = currentTheme === "light" ? "dark" : "light";
  applyTheme(currentTheme);
  chrome.storage.local.set({ theme: currentTheme });
}

function applyTheme(theme) {
  if (theme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    elements.sunIcon.classList.remove("hidden");
    elements.moonIcon.classList.add("hidden");
  } else {
    document.documentElement.removeAttribute("data-theme");
    elements.sunIcon.classList.add("hidden");
    elements.moonIcon.classList.remove("hidden");
  }
}

function updateCharCount() {
  const len = elements.inputText.value.length;
  if (elements.charCount) {
    elements.charCount.textContent = `${len} chars`;
  }
}

function updateGenerateButton() {
  const hasText = elements.inputText.value.trim().length > 0;
  const hasSettings = Boolean(settings.apiKey && settings.model);
  elements.generateBtn.disabled = !hasText || isProcessing;

  if (!hasSettings && elements.btnText) {
    elements.btnText.textContent = "Open Settings";
  } else if (isProcessing && elements.btnText) {
    elements.btnText.textContent = "Enhancing...";
  } else if (elements.btnText) {
    elements.btnText.textContent = "Enhance";
  }
}

async function loadSettingsOnce() {
  const data = await chrome.storage.local.get(["groqApiKey", "groqModel"]);
  settings = {
    apiKey: typeof data.groqApiKey === "string" ? data.groqApiKey : "",
    model: typeof data.groqModel === "string" ? data.groqModel : "",
  };

  if (settings.apiKey) {
    groq.setApiKey(settings.apiKey);
  }

  updateGenerateButton();
}

async function restoreOperation() {
  const data = await chrome.storage.local.get("lastOperation");
  const op =
    typeof data.lastOperation === "string" ? data.lastOperation : "shorten";
  if (elements.operationSelect) {
    elements.operationSelect.value = op;
  }
}

function applyTextFromQueryParam() {
  const urlParams = new URLSearchParams(window.location.search);
  const textParam = urlParams.get("text");
  if (textParam) {
    elements.inputText.value = decodeURIComponent(textParam);
  }
}

async function handleGeneration() {
  const text = elements.inputText.value.trim();
  if (!text) return;

  if (!settings.apiKey || !settings.model) {
    chrome.runtime.openOptionsPage();
    return;
  }

  isProcessing = true;
  updateGenerateButton();

  // Show output section with animation
  elements.outputSection.classList.remove("hidden");
  elements.outputBox.textContent = "";
  elements.errorBox.classList.add("hidden");

  // Scroll to output
  setTimeout(() => {
    elements.outputSection.scrollIntoView({ behavior: "smooth", block: "end" });
  }, 100);

  const operation = elements.operationSelect.value;
  const systemPrompt = getInstructionForOperation(operation);
  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: text },
  ];

  try {
    await groq.chat(settings.model, messages, (_chunk, textSoFar) => {
      elements.outputBox.textContent = textSoFar;
      // Auto-scroll output box
      elements.outputBox.scrollTop = elements.outputBox.scrollHeight;
    });
  } catch (error) {
    elements.errorBox.textContent = `Error: ${
      error?.message || "Unknown error"
    }`;
    elements.errorBox.classList.remove("hidden");
  } finally {
    isProcessing = false;
    updateGenerateButton();
  }
}

function getInstructionForOperation(operation) {
  const baseRules = `
You are an expert professional writing assistant.

Follow these rules for every operation:
- Preserve the original meaning, intent, facts, requirements, and constraints.
- Do not invent, assume, or add information that is not supported by the input.
- Do not change names, numbers, dates, technical terms, or specific requirements unless explicitly requested.
- Improve clarity, grammar, structure, and readability where appropriate.
- Preserve the original language unless the task requires otherwise.
- Return ONLY the transformed text.
- Do not add explanations, commentary, introductions, conclusions, or meta-information.
`;

  const tasks = {
    shorten: `
Task:
Rewrite the text to be shorter and more concise.
- Remove repetition, filler, unnecessary words, and redundant phrases.
- Preserve all essential information and the original intent.
- Do not remove important context simply to reduce length.
`,

    lengthen: `
Task:
Rewrite the text to be longer and more detailed.
- Expand ideas that are already present in the original text.
- Add clarification and useful context only when they can be derived from the original text.
- Do not introduce new facts, opinions, examples, or assumptions.
- Avoid repetition and unnecessary padding.
`,

    descriptive: `
Task:
Rewrite the text to be more descriptive and vivid.
- Improve imagery, specificity, and descriptive language where appropriate.
- Make the writing more engaging while preserving the original meaning.
- Do not invent unsupported details.
`,

    informative: `
Task:
Rewrite the text to be clearer, more precise, and more informative.
- Improve organization, logical flow, and clarity.
- Clarify confusing or ambiguous wording without changing the intended meaning.
- Make important information easier to understand.
- Do not add unsupported facts or claims.
`,

    rephrase: `
Task:
Rephrase the text using different wording and sentence structures.
- Preserve the exact meaning, intent, tone, and level of certainty.
- Improve natural flow, readability, and linguistic variety.
- Avoid unnecessary changes to wording that is already clear.
`,

    simplify: `
Task:
Simplify the text so that it is easy for an average reader to understand.

Guidelines:
- Use simple, familiar, and easy-to-understand words.
- Replace complex vocabulary with simpler alternatives when possible.
- Break long or complicated sentences into shorter, clearer sentences.
- Simplify complex sentence structures.
- Remove unnecessary jargon, filler, and confusing phrasing.
- Explain technical or difficult concepts in simpler language when the explanation can be derived from the original text.
- Preserve all important information, facts, instructions, and the original meaning.
- Do not make the text childish, overly casual, or less precise than necessary.
- Do not summarize unless shortening is necessary to remove redundancy.
- Do not add new information or assumptions.
- The final text should feel natural, clear, and easy to understand.
`,

    improvePrompt: `
Task:
Improve the user's prompt so that an AI agent can understand and execute it more effectively.

Guidelines:
- Preserve the user's original goal, intent, requirements, constraints, and expected outcome.
- Make the prompt clear, specific, unambiguous, and logically structured.
- Remove unnecessary words, repetition, and vague phrasing.
- Organize requirements in a logical order.
- Clarify what the agent is expected to do, when this can be inferred from the original text.
- Make instructions actionable and easy for an AI agent to follow.
- Preserve important context, inputs, constraints, and desired output format.
- Resolve obvious ambiguity only when the intended meaning is clear from the original prompt.
- Do not invent missing requirements, facts, tools, data, or constraints.
- Do not change the user's objective.
- Do not add unnecessary role-playing, generic instructions, or overly complicated prompt-engineering language.
- Return a polished, production-ready prompt that the user can copy and give directly to an AI agent.
`,

    email: `
Task:
Rewrite and improve this email.
- Correct grammar, spelling, punctuation, and awkward phrasing.
- Use a clear, professional, natural, and appropriately polite tone.
- Improve structure and readability.
- Preserve the sender's original intent, requests, facts, and level of urgency.
- Do not add information, commitments, promises, or assumptions.
- Keep the email appropriately concise unless the original requires more detail.
`,

    default: `
Task:
Improve the overall writing quality.
- Improve grammar, clarity, readability, flow, and word choice.
- Preserve the original meaning, tone, intent, and important details.
- Make only changes that meaningfully improve the writing.
`,
  };

  return `${baseRules}\n${tasks[operation] || tasks.default}`;
}
