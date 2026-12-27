function getProblemSlug() {
  const parts = window.location.pathname.split("/").filter(Boolean);
  const idx = parts.indexOf("problems");
  return idx !== -1 && parts[idx + 1] ? parts[idx + 1] : "unknown-problem";
}

function extractProblemText() {
  const metaDesc = document.querySelector('meta[name="description"]')?.content || "";
  const descEl =
    document.querySelector('[data-track-load="description_content"]') ||
    document.querySelector(".elfjS") ||
    document.querySelector("div[class*='content']");
  const titleEl = document.querySelector('a[href^="/problems/"]') || document.querySelector("h1");

  return {
    title: titleEl ? titleEl.innerText.trim() : getProblemSlug().replace(/-/g, " "),
    description: (descEl?.innerText || metaDesc).trim().slice(0, 3500)
  };
}

async function fetchAIHints(title, description, apiKey) {
  const prompt = `You are a strict DSA mentor. Analyze this LeetCode problem and generate EXACTLY 3 progressive, spoiler-free hints.
Rules:
- Do NOT write any code or pseudocode.
- Hint 1 (Concept): A gentle intuition nudge.
- Hint 2 (Pattern): The optimal data structure or algorithmic pattern and why.
- Hint 3 (Edge Cases): Key edge cases, constraints, or time/space complexity target.
- Return ONLY a valid JSON array of 3 strings, nothing else.

Problem Title: ${title}
Description:
${description}`;

  // Free-tier Flash model endpoint (update model ID if AI Studio lists a newer Flash model)
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" }
    })
  });

  if (!res.ok) {
    throw new Error(`API Error ${res.status}: Check your API key or quota.`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
  const hints = JSON.parse(rawText);

  if (!Array.isArray(hints) || hints.length < 3) {
    throw new Error("Unexpected response format from AI.");
  }
  return hints.slice(0, 3);
}

function injectHintLadder() {
  if (document.getElementById("hint-ladder-root")) return;

  const slug = getProblemSlug();
  let hints = [];
  let unlockedLevel = 0;

  const root = document.createElement("div");
  root.id = "hint-ladder-root";
  root.innerHTML = `
    <button id="hl-toggle-btn">💡 Hint Ladder</button>
    <div id="hl-panel" class="hl-hidden">
      <div class="hl-header">
        <span>AI Progressive Hints</span>
        <button id="hl-close-btn">✕</button>
      </div>
      <div id="hl-problem-name">${slug.replace(/-/g, " ")}</div>
      <div id="hl-hints-list"></div>
      <button id="hl-next-btn">Analyze & Unlock Hint 1</button>
      <div id="hl-status"></div>
    </div>
  `;
  document.body.appendChild(root);

  const panel = document.getElementById("hl-panel");
  const list = document.getElementById("hl-hints-list");
  const nextBtn = document.getElementById("hl-next-btn");
  const status = document.getElementById("hl-status");

  document.getElementById("hl-toggle-btn").addEventListener("click", () => {
    panel.classList.toggle("hl-hidden");
  });

  document.getElementById("hl-close-btn").addEventListener("click", () => {
    panel.classList.add("hl-hidden");
  });

  function showNextHint() {
    if (unlockedLevel >= hints.length) return;
    const card = document.createElement("div");
    card.className = "hl-hint-card";
    card.innerText = hints[unlockedLevel];
    list.appendChild(card);
    unlockedLevel++;

    chrome.storage.local.get(["hintLogs"], (data) => {
      const logs = data.hintLogs || [];
      logs.push({ slug, level: unlockedLevel, timestamp: Date.now() });
      chrome.storage.local.set({ hintLogs: logs });
    });

    if (unlockedLevel < hints.length) {
      nextBtn.innerText = `Unlock Hint ${unlockedLevel + 1} of 3`;
    } else {
      nextBtn.innerText = "All hints unlocked";
      nextBtn.disabled = true;
      status.innerText = "Try coding it before opening Solutions!";
    }
  }

  nextBtn.addEventListener("click", async () => {
    if (hints.length > 0) {
      showNextHint();
      return;
    }

    const storage = await chrome.storage.local.get(["geminiApiKey", `cache_${slug}`]);
    if (storage[`cache_${slug}`]) {
      hints = storage[`cache_${slug}`];
      showNextHint();
      return;
    }

    if (!storage.geminiApiKey) {
      status.style.color = "#f87171";
      status.innerText = "Click the extension icon and save your Gemini API key first.";
      return;
    }

    nextBtn.disabled = true;
    nextBtn.innerText = "Analyzing problem...";
    status.style.color = "#94a3b8";
    status.innerText = "Reading constraints & patterns...";

    try {
      const { title, description } = extractProblemText();
      hints = await fetchAIHints(title, description, storage.geminiApiKey);
      await chrome.storage.local.set({ [`cache_${slug}`]: hints });
      nextBtn.disabled = false;
      status.style.color = "#4ade80";
      status.innerText = "";
      showNextHint();
    } catch (err) {
      nextBtn.disabled = false;
      nextBtn.innerText = "Retry Analyze";
      status.style.color = "#f87171";
      status.innerText = err.message;
    }
  });
}

injectHintLadder();