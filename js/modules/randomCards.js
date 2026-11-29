// js/modules/randomCards.js
import { renderCardsGrid, attachClickHandlers } from "./cardRenderer.js";
import { loadCards, saveCards } from "../utils/storage.js";
import { fetchAllCards } from "../api/gasClient.js";

const RANDOM_COUNT = 20;

export async function initRandomCards() {
  console.log("🎲 Инициализация случайных карточек...");
  const container = document.querySelector(".models-grid");
  if (!container) return;

  container.innerHTML =
    '<div style="text-align:center; padding:40px;">⏳ Загрузка случайных инструкций...</div>';

  let hasCached = false;
  let oldCards = [];

  // Функция для рендера с гарантированным добавлением обработчиков
  const renderAndAttach = (cards) => {
    renderCardsGrid(cards);
    // Принудительно добавляем обработчики после рендера
    setTimeout(() => attachClickHandlers(), 50);
  };

  // 1. Показываем из кэша
  const cached = loadCards();
  if (cached.length) {
    hasCached = true;
    oldCards = cached;
    renderAndAttach(getRandomSubset(cached, RANDOM_COUNT));
  }

  // 2. Фоновое обновление с сервера
  try {
    const freshCards = await fetchAllCards();
    if (freshCards.length) {
      saveCards(freshCards);

      // Проверяем, изменились ли данные
      const needUpdate = !hasCached || freshCards.length !== oldCards.length;

      if (needUpdate) {
        console.log("🔄 Обновляем случайные карточки с сервера");
        renderAndAttach(getRandomSubset(freshCards, RANDOM_COUNT));
      } else {
        console.log("✅ Данные не изменились");
        // Даже если не обновляем, убеждаемся, что обработчики есть
        attachClickHandlers();
      }
    }
  } catch (e) {
    console.error("Ошибка загрузки с сервера:", e);
    if (!hasCached) {
      container.innerHTML =
        '<p style="color:red;">Не удалось загрузить данные. Проверьте соединение.</p>';
    } else {
      // Убеждаемся, что обработчики есть даже при ошибке
      attachClickHandlers();
    }
  }
}

function getRandomSubset(arr, count) {
  if (!arr.length) return [];
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}
