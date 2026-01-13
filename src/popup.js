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
You are a professional writing assistant.
Strictly preserve the original meaning.
Do not introduce new facts or assumptions.
Return only the transformed text. Do not add explanations.
`;

  switch (operation) {
    case "shorten":
      return `${baseRules} Task: Rewrite the text to be shorter and more concise. Remove redundancy.`;
    case "lengthen":
      return `${baseRules} Task: Rewrite the text to be longer and more detailed. Add helpful clarification.`;
    case "descriptive":
      return `${baseRules} Task: Rewrite the text to be more descriptive and vivid.`;
    case "informative":
      return `${baseRules} Task: Rewrite the text to be clearer and more informative.`;
    case "rephrase":
      return `${baseRules} Task: Rephrase the text to improve flow and variety.`;
    case "email":
      return `${baseRules} Task: Fix and improve this email. correct grammar, ensure professional tone.`;
    default:
      return `${baseRules} Task: Improve the writing quality.`;
  }
}
