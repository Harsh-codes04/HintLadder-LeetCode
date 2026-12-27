const input = document.getElementById("api-key");
const msg = document.getElementById("msg");

chrome.storage.local.get(["geminiApiKey"], (data) => {
  if (data.geminiApiKey) input.value = data.geminiApiKey;
});

document.getElementById("save-btn").addEventListener("click", () => {
  const key = input.value.trim();
  chrome.storage.local.set({ geminiApiKey: key }, () => {
    msg.innerText = key ? "API key saved! Refresh LeetCode." : "Key cleared.";
  });
});