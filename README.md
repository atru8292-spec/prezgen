# PrezGen — AI генератор презентаций

Создаёт презентации, где **каждый слайд = одна картинка из нейросети**.
Внутри живёт «AI-арт-директор»: он сам продумывает композицию каждого слайда
(по дизайнерским правилам и анти-нейрослоп фильтру), пишет промт и генерит картинку.

- **Текст** слайдов — OpenAI (GPT)
- **Картинки** слайдов — Kie.ai / Nano Banana (Gemini 2.5 Flash Image)
- **Стек** — Next.js 14 (фронт + бэк в одном), деплой на Vercel
- Ключи API хранятся на сервере в `.env` и **в браузер не попадают**

---

## Как работает

1. Пишешь **тему** + что должно быть включено
2. **Тексты**: либо AI пишет сам, либо пишешь каждый слайд вручную
3. **Стиль**: выбираешь арт-направление **или** загружаешь до 4 референсов —
   AI сканит их и извлекает палитру/типографику/настроение
4. **⚡ Собрать всю презу** — арт-директор проектирует каждый слайд (варьирует композицию,
   не повторяет шаблон) и генерит картинки
5. **Экспорт в PDF**

Адаптив: на десктопе — 3 колонки (слайды / дизайн / поля), на мобилке — вкладки снизу.

---

## Запуск локально

```bash
# 1. Установить зависимости
npm install

# 2. Создать файл с ключами
cp .env.example .env.local
# открой .env.local и вставь свои ключи (см. ниже)

# 3. Запустить
npm run dev
# открой http://localhost:3000
```

### Ключи в `.env.local`

```env
OPENAI_API_KEY=sk-...            # ключ OpenAI (платформа platform.openai.com)
KIE_API_KEY=...                  # ключ Kie.ai

# опционально:
OPENAI_MODEL=gpt-4o              # модель текста
KIE_API_URL=https://api.kie.ai/v1/images/generations
KIE_IMAGE_MODEL=google/nano-banana
```

---

## Заливка на GitHub

```bash
git init
git add .
git commit -m "init prezgen"
git branch -M main
git remote add origin https://github.com/ТВОЙ_ЛОГИН/prezgen.git
git push -u origin main
```

> `.env.local` уже в `.gitignore` — ключи **не** попадут в репозиторий. Это правильно.

---

## Деплой на Vercel

1. Зайди на [vercel.com](https://vercel.com) → **Add New → Project**
2. Импортируй репозиторий `prezgen` с GitHub
3. Framework определится как **Next.js** автоматически — ничего менять не нужно
4. Перед деплоем открой **Environment Variables** и добавь:
   - `OPENAI_API_KEY` = твой ключ OpenAI
   - `KIE_API_KEY` = твой ключ Kie
   - (опц.) `OPENAI_MODEL`, `KIE_API_URL`, `KIE_IMAGE_MODEL`
5. **Deploy** → через минуту получишь рабочую ссылку

При изменении ключей: Vercel → Project → Settings → Environment Variables → Redeploy.

---

## Про Kie API

Генерация картинок идёт через официальный асинхронный API Kie (Nano Banana):
создаём задачу на `/api/v1/jobs/createTask`, потом опрашиваем результат на
`/api/v1/jobs/recordInfo`. Всё это уже зашито в `app/api/generate-image/route.ts`.

Поменять модель (напр. на `google/nano-banana-pro`) или аспект — там же, в начале файла.

---

## Где что лежит

```
prezgen/
├── app/
│   ├── page.tsx                  ← весь интерфейс (адаптив десктоп/мобайл)
│   ├── layout.tsx                ← подключение шрифтов
│   ├── globals.css               ← дизайн-токены и базовые стили
│   └── api/
│       ├── generate-text/        ← OpenAI: тексты + арт-директор
│       ├── generate-image/       ← Kie / Nano Banana: картинки  ❗ настройка тут
│       └── scan-refs/            ← OpenAI vision: скан референсов
├── lib/
│   └── design.ts                 ← АРТ-НАПРАВЛЕНИЯ + анти-слоп правила (редактируй стили тут)
├── .env.example                  ← шаблон ключей
└── README.md
```

### Добавить свой стиль

Открой `lib/design.ts` → массив `ART_DIRECTIONS` → добавь объект
`{ id, label, swatch, brief }`. `brief` — это бриф арт-директору на английском.

---

Сделано для быстрой сборки красивых, нешаблонных презентаций. Удачи 🌿
