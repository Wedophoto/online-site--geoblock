// js/modules/cardRenderer.js
export function escapeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getDifficultyLevel(difficulty) {
  const map = { easy: 1, hard: 2, pro: 3 };
  return map[difficulty] || 0;
}

export function getDifficultyText(difficulty) {
  const map = { easy: "Начальный", hard: "Средний", pro: "Сложный" };
  return map[difficulty] || "";
}

export function renderCard(card) {
  const pdfLink = card.pdf?.id
    ? `https://drive.google.com/file/d/${card.pdf.id}/preview`
    : "#";
  const videoLink = card.videoUrl || "#";
  const imgUrl = card.imageUrl || "";
  const difficultyLevel = getDifficultyLevel(card.difficulty);
  const difficultyText = getDifficultyText(card.difficulty);

  return `
    <div class="model-card" data-title="${escapeHtml(card.title)}"
         data-desc="${escapeHtml(card.description || "")}"
         data-img="${escapeHtml(imgUrl)}"
         data-pdf="${escapeHtml(pdfLink)}"
         data-video="${escapeHtml(videoLink)}"
         data-difficulty="${escapeHtml(card.difficulty || "")}">
      <img src="${imgUrl}" alt="${card.title}" class="model-image" loading="lazy" 
           onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 200 150\'><rect fill=\'%23f0f0f0\' width=\'200\' height=\'150\'/><text x=\'50%\' y=\'50%\' dominant-baseline=\'middle\' text-anchor=\'middle\' fill=\'%23999\' font-size=\'14\'>Нет фото</text></svg>'">
      <h3 class="model-title">${escapeHtml(card.title)}</h3>
      <p class="model-description">${escapeHtml(card.description?.substring(0, 100) || "")}${card.description?.length > 100 ? "..." : ""}</p>
      <div class="difficulty-segment" style="margin: 12px 0 8px; width: 100%">
        <div class="segments" style="display: flex; gap: 6px;">
          <div class="segment" style="flex:1; height:15px; background:${difficultyLevel >= 1 ? "#22c55e" : "#e9ecef"}; border-radius:20px; display:flex; align-items:center; justify-content:center; font-size:0.7rem; font-weight:600; color:${difficultyLevel >= 1 ? "white" : "transparent"};">${difficultyLevel === 1 ? difficultyText : ""}</div>
          <div class="segment" style="flex:1; height:15px; background:${difficultyLevel >= 2 ? "#f59e0b" : "#e9ecef"}; border-radius:20px; display:flex; align-items:center; justify-content:center; font-size:0.7rem; font-weight:600; color:${difficultyLevel >= 2 ? "white" : "transparent"};">${difficultyLevel === 2 ? difficultyText : ""}</div>
          <div class="segment" style="flex:1; height:15px; background:${difficultyLevel >= 3 ? "#ef4444" : "#e9ecef"}; border-radius:20px; display:flex; align-items:center; justify-content:center; font-size:0.7rem; font-weight:600; color:${difficultyLevel >= 3 ? "white" : "transparent"};">${difficultyLevel === 3 ? difficultyText : ""}</div>
        </div>
      </div>
      <div class="model-details">
        ${videoLink !== "#" ? `<a href="${videoLink}" target="_blank" class="video-btn"><i class="fas fa-play"></i> Видео</a>` : ""}
      </div>
      <a href="${pdfLink}" target="_blank" class="instruction-btn">
        <i class="fas fa-file-pdf"></i> Открыть инструкцию
      </a>
    </div>
  `;
}

export function renderCardsGrid(cards, containerSelector = ".models-grid") {
  const container = document.querySelector(containerSelector);
  if (!container) return;
  if (!cards.length) {
    container.innerHTML =
      '<p class="no-models">Нет моделей для отображения</p>';
    return;
  }
  container.innerHTML = cards.map(renderCard).join("");
  attachClickHandlers();
}

export function attachClickHandlers() {
  const modal = document.getElementById("cardModal");
  if (!modal) {
    console.warn("Модальное окно не найдено");
    return;
  }

  // Функция закрытия
  const closeModal = () => modal.classList.remove("active");

  // Настраиваем закрытие (только один раз, чтобы не дублировать)
  if (!modal._handlersAttached) {
    const closeBtn = document.querySelector(".modal-close-btn");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("active"))
        closeModal();
    });
    modal._handlersAttached = true;
  }

  // Находим все карточки и добавляем обработчики
  const cards = document.querySelectorAll(".model-card");
  console.log(`🖱️ Добавляем обработчики на ${cards.length} карточек`);

  cards.forEach((card) => {
    // Убираем старый обработчик, если был
    if (card._clickHandler) {
      card.removeEventListener("click", card._clickHandler);
    }

    // Создаём новый обработчик
    const handler = (e) => {
      if (
        e.target.closest(".video-btn") ||
        e.target.closest(".instruction-btn")
      )
        return;

      const title = card.dataset.title || "";
      const desc = card.dataset.desc || "";
      const img = card.dataset.img || "";
      const pdfLink = card.dataset.pdf || "#";
      const videoLink = card.dataset.video || "#";

      document.getElementById("modalTitle").textContent = title;
      document.getElementById("modalDesc").textContent = desc;
      document.getElementById("modalImg").src = img;
      document.getElementById("modalImg").alt = title;

      let actionsHtml = "";
      if (pdfLink && pdfLink !== "#") {
        actionsHtml += `<a href="${pdfLink}" target="_blank" class="modal-btn modal-btn-pdf"><i class="fas fa-file-pdf"></i> Открыть инструкцию</a>`;
      }
      if (videoLink && videoLink !== "#") {
        actionsHtml += `<a href="${videoLink}" target="_blank" class="modal-btn modal-btn-video"><i class="fas fa-play"></i> Смотреть видео</a>`;
      }
      document.getElementById("modalActions").innerHTML = actionsHtml;

      modal.classList.add("active");
    };

    card._clickHandler = handler;
    card.addEventListener("click", handler);
  });
}
