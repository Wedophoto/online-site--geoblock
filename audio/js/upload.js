// js/upload.js — оптимизированная версия для быстрой загрузки
import { loadDynamicBlocks } from "./modules/dynamicBlocks.js";
import { initModalImageZoomObserver } from "./modules/modalImageZoom.js";
import { initCardsGrid } from "./modules/cardsGrid.js";

// 🚀 НЕМЕДЛЕННЫЙ СТАРТ (ещё до DOMContentLoaded)
if (document.readyState === "loading") {
  // Если DOM ещё не готов, запускаем инициализацию сразу после первой отрисовки
  requestIdleCallback(
    () => {
      initCardsGrid().catch(console.error);
    },
    { timeout: 100 },
  );
} else {
  // DOM уже готов — запускаем мгновенно
  initCardsGrid().catch(console.error);
}

// Вспомогательные модули можно загрузить позже
document.addEventListener("DOMContentLoaded", async () => {
  console.log("📢 upload.js: загрузка дополнительных модулей");

  // Загружаем динамические блоки асинхронно (не блокируем)
  loadDynamicBlocks().catch(console.error);

  // Инициализируем модальное окно изображений
  initModalImageZoomObserver();

  console.log("✅ upload.js: все модули инициализированы");
});

// Фикс позиций следов динозавров
function fixDinoFootprints() {
  const footprints = document.querySelectorAll("#dino-card .dino-footprint");
  const positions = [
    { top: "15%", left: "10%", delay: 0, size: "1.3rem" },
    { top: "55%", left: "35%", delay: 0.1, size: "1.8rem" },
    { top: "30%", left: "65%", delay: 0.2, size: "1.5rem" },
    { top: "75%", left: "20%", delay: 0.3, size: "1.3rem" },
    { top: "20%", left: "50%", delay: 0.4, size: "1.6rem" },
    { top: "45%", left: "80%", delay: 0.5, size: "1.4rem" },
    { top: "80%", left: "55%", delay: 0.6, size: "1.7rem" },
    { top: "10%", left: "80%", delay: 0.7, size: "1.3rem" },
    { top: "60%", left: "60%", delay: 0.8, size: "1.5rem" },
    { top: "40%", left: "15%", delay: 0.9, size: "1.6rem" },
    { top: "85%", left: "75%", delay: 1.0, size: "1.4rem" },
  ];

  footprints.forEach((footprint, index) => {
    if (positions[index]) {
      footprint.style.top = positions[index].top;
      footprint.style.left = positions[index].left;
      footprint.style.fontSize = positions[index].size;
      footprint.style.animationDelay = positions[index].delay + "s";
    }
  });
}

// Запускаем после загрузки страницы
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", fixDinoFootprints);
} else {
  fixDinoFootprints();
}
