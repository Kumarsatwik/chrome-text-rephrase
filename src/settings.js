const elements = {
  groqModelInput: document.getElementById("groqModelInput"),
  groqApiKeyInput: document.getElementById("groqApiKeyInput"),
  saveBtn: document.getElementById("saveBtn"),
  saveStatus: document.getElementById("saveStatus"),
};

// Debounce utility function
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

document.addEventListener("DOMContentLoaded", async () => {
  await loadSettings();

  // Auto-save on input change
  elements.groqApiKeyInput.addEventListener(
    "input",
    debounce(saveSettings, 500)
  );
  elements.groqModelInput.addEventListener(
    "input",
    debounce(saveSettings, 500)
  );

  elements.saveBtn.addEventListener("click", saveSettings);

  // Also save on Enter key
  elements.groqApiKeyInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") saveSettings();
  });
  elements.groqModelInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") saveSettings();
  });
});

async function loadSettings() {
  const data = await chrome.storage.local.get(["groqApiKey", "groqModel"]);
  const model = typeof data.groqModel === "string" ? data.groqModel : "";
  const apiKey = typeof data.groqApiKey === "string" ? data.groqApiKey : "";

  elements.groqModelInput.value = model;
  elements.groqApiKeyInput.value = apiKey;
}

async function saveSettings() {
  const model = elements.groqModelInput.value.trim();
  const apiKey = elements.groqApiKeyInput.value.trim();

  if (!model || !apiKey) {
    elements.saveStatus.textContent = "Model name and API key are required.";
    return;
  }

  try {
    await chrome.storage.local.set({
      groqModel: model,
      groqApiKey: apiKey,
    });
    elements.saveStatus.textContent = "Saved.";
  } catch (error) {
    elements.saveStatus.textContent = `Save failed: ${
      error?.message || "Unknown error"
    }`;
    return;
  }

  setTimeout(() => {
    elements.saveStatus.textContent = "";
  }, 2000);
}
