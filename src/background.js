const APINamespace = typeof browser !== "undefined" ? browser : chrome;

APINamespace.runtime.onInstalled.addListener(() => {
  APINamespace.contextMenus.create({
    id: "ai-improve-selection",
    title: "Improve selection with AI",
    contexts: ["selection"],
  });
});

APINamespace.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "ai-improve-selection" || !tab?.id) return;
  try {
    const [{ result }] = await APINamespace.scripting.executeScript({
      target: { tabId: tab.id },
      func: () =>
        window.getSelection ? String(window.getSelection()).trim() : "",
    });
    const text = result || "";
    const url = APINamespace.runtime.getURL(
      `src/popup.html?text=${encodeURIComponent(text)}`
    );
    await APINamespace.tabs.create({ url });
  } catch (e) {}
});
