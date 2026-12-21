// js/modules/cardsGrid.js
const GAS_APP_URL =
  "https://script.google.com/macros/s/AKfycbyQBWZZRrIGT6HIy78uvYqNqqo2CDISHIqOPMPTEG1mCvH4gxEn9QJXqlYaHVAV0zBu/exec";

function getDifficultyLevel(difficulty) {
  const map = { easy: 1, hard: 2, pro: 3 };
  return map[difficulty] || 0;
}

function getDifficultyText(difficulty) {
  const map = { easy: "Начальный", hard: "Средний", pro: "Сложный" };
  return map[difficulty] || "";
}

function escapeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderGrid(cards, sectionId) {
  const container = document.querySelector(".models-grid");
  if (!container) return;

  const sectionCards = cards.filter((c) => c.section === sectionId);
  sectionCards.sort((a, b) => a.title.localeCompare(b.title, "ru"));

  if (sectionCards.length === 0) {
    container.innerHTML =
      '<p class="no-models">В этом разделе пока нет моделей.</p>';
    return;
  }

  container.innerHTML = sectionCards
    .map((card, index) => {
      const pdfLink = card.pdf?.id
        ? `https://drive.google.com/file/d/${card.pdf.id}/preview`
        : "#";
      const videoLink = card.videoUrl || "#";
      const imgUrl = card.imageUrl || "";
      const difficultyLevel = getDifficultyLevel(card.difficulty);
      const difficultyText = getDifficultyText(card.difficulty);

      return `
    <div class="model-card" data-card-index="${index}" 
         data-title="${escapeHtml(card.title)}"
         data-desc="${escapeHtml(card.description || "")}"
         data-img="${escapeHtml(imgUrl)}"
         data-pdf="${escapeHtml(pdfLink)}"
         data-video="${escapeHtml(videoLink)}"
         data-difficulty="${escapeHtml(card.difficulty || "")}">
      <img src="${imgUrl}" alt="${card.title}" class="model-image" loading="lazy" onerror="...">
      <h3 class="model-title">${escapeHtml(card.title)}</h3>
      <p class="model-description">${escapeHtml(card.description ? card.description.substring(0, 100) : "")}${card.description?.length > 100 ? "..." : ""}</p>
      <div class="difficulty-segment" style="margin: 12px 0 8px; width: 100%">
        <div class="segments" style="display: flex; gap: 6px;">
          <div class="segment" style="flex:1; height:15px; background:${difficultyLevel >= 1 ? "#22c55e" : "#e9ecef"}; border-radius:20px; display:flex; align-items:center; justify-content:center; font-size:0.7rem; font-weight:600; color:${difficultyLevel >= 1 ? "white" : "transparent"};">${difficultyLevel === 1 ? difficultyText : ""}</div>
          <div class="segment" style="flex:1; height:15px; background:${difficultyLevel >= 2 ? "#f59e0b" : "#e9ecef"}; border-radius:20px; display:flex; align-items:center; justify-content:center; font-size:0.7rem; font-weight:600; color:${difficultyLevel >= 2 ? "white" : "transparent"};">${difficultyLevel === 2 ? difficultyText : ""}</div>
          <div class="segment" style="flex:1; height:15px; background:${difficultyLevel >= 3 ? "#ef4444" : "#e9ecef"}; border-radius:20px; display:flex; align-items:center; justify-content:center; font-size:0.7rem; font-weight:600; color:${difficultyLevel >= 3 ? "white" : "transparent"};">${difficultyLevel === 3 ? difficultyText : ""}</div>
        </div>
      </div>
      <div class="model-details">
        ${videoLink !== "#" ? `<a href="${videoLink}" target="_blank" class="video-btn" data-video-link><i class="fas fa-play"></i> Видео</a>` : ""}
      </div>
      <a href="${pdfLink}" target="_blank" class="instruction-btn" data-pdf-link>
        <i class="fas fa-file-pdf"></i> Открыть инструкцию
      </a>
    </div>
  `;
    })
    .join("");

  attachCardClickHandlers();
}

function attachCardClickHandlers() {
  const modal = document.getElementById("cardModal");
  if (!modal) return;

  const closeModal = () => modal.classList.remove("active");
  document
    .querySelector(".modal-close-btn")
    ?.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("active")) closeModal();
  });

  document.querySelectorAll(".model-card").forEach((card) => {
    const newCard = card.cloneNode(true);
    card.parentNode.replaceChild(newCard, card);

    newCard.addEventListener("click", (e) => {
      if (
        e.target.closest(".video-btn") ||
        e.target.closest(".instruction-btn")
      )
        return;

      document.getElementById("modalTitle").textContent =
        newCard.dataset.title || "";
      document.getElementById("modalDesc").textContent =
        newCard.dataset.desc || "";
      document.getElementById("modalImg").src = newCard.dataset.img || "";

      let actionsHtml = "";
      if (newCard.dataset.pdf !== "#")
        actionsHtml += `<a href="${newCard.dataset.pdf}" target="_blank" class="modal-btn modal-btn-pdf"><i class="fas fa-file-pdf"></i> Открыть инструкцию</a>`;
      if (newCard.dataset.video !== "#")
        actionsHtml += `<a href="${newCard.dataset.video}" target="_blank" class="modal-btn modal-btn-video"><i class="fas fa-play"></i> Смотреть видео</a>`;
      document.getElementById("modalActions").innerHTML = actionsHtml;

      modal.classList.add("active");
    });
  });
}

function showNotification(count) {
  const toast = document.createElement("div");
  toast.className = "new-notify-toast";
  const link = `novye-instruktsii-new.htm?q=${count}`;
  const finalLink = window.location.href.includes("teams/")
    ? link
    : `teams/${link}`;

  toast.innerHTML = `
    <div class="new-notify-content">
      <div class="new-notify-title">Новые инструкции!</div>
      <div class="new-notify-text">Доступно новых позиций: ${count}.</div>
      <a href="${finalLink}" style="color: #4f46e5; text-decoration: none; font-weight: 500; font-size: 0.9rem;">Смотреть &rarr;</a>
    </div>
    <button class="new-notify-close" onclick="this.parentElement.remove()">&times;</button>
  `;

  toast.addEventListener("click", (e) => {
    if (!e.target.classList.contains("new-notify-close"))
      window.location.href = finalLink;
  });

  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("show"));
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 400);
  }, 15000);
}

// ГЛАВНАЯ ФУНКЦИЯ — стратегия "сначала кэш, потом сервер"
export async function initCardsGrid() {
  console.log("🚀 Инициализация страницы категории...");

  const sectionId =
    window.location.pathname.split("/").pop().replace(".htm", "") || "general";
  console.log(`📍 Текущая секция: ${sectionId}`);

  let oldIds = new Set();

  // 🔥 ШАГ 1: МГНОВЕННО показываем из localStorage (как было в upload.js)
  const cachedCards = localStorage.getItem("site_cards");
  let hasCached = false;

  if (cachedCards) {
    try {
      const cards = JSON.parse(cachedCards);
      if (cards.length > 0) {
        console.log(`📦 Мгновенная загрузка из кэша: ${cards.length} карточек`);
        renderGrid(cards, sectionId);
        oldIds = new Set(cards.map((c) => c.id));
        hasCached = true;
      }
    } catch (e) {
      console.warn("Ошибка чтения кэша:", e);
    }
  }

  // 🔥 ШАГ 2: Фоновое обновление с сервера
  try {
    console.log("⏳ Фоновая загрузка с сервера...");
    const res = await fetch(GAS_APP_URL + "?action=getCards&t=" + Date.now());
    const freshCards = await res.json();

    if (Array.isArray(freshCards) && freshCards.length > 0) {
      console.log(`🌐 Сервер вернул ${freshCards.length} карточек`);

      // Проверяем, есть ли новые карточки
      const newItems = freshCards.filter((c) => !oldIds.has(c.id));

      if (newItems.length > 0 || !hasCached) {
        console.log(
          `🔄 Обновляем интерфейс${newItems.length > 0 ? `, найдено ${newItems.length} новых` : ""}`,
        );
        localStorage.setItem("site_cards", JSON.stringify(freshCards));
        renderGrid(freshCards, sectionId);

        if (newItems.length > 0) {
          showNotification(newItems.length);
        }
      } else {
        console.log("✅ Данные не изменились, обновляем только timestamp кэша");
        localStorage.setItem("site_cards", JSON.stringify(freshCards));
      }
    }
  } catch (e) {
    console.error("❌ Ошибка загрузки с сервера:", e);
    if (!hasCached) {
      const container = document.querySelector(".models-grid");
      if (container) {
        container.innerHTML =
          '<p class="no-models">Ошибка загрузки данных. Проверьте соединение.</p>';
      }
    }
  }
}
