# Локатор на офиси за ConvertBuilder

Собствен, безплатен локатор за всички чекаути. Работи върху нативния чекаут. Не ползва Изпрати.БГ, RevOrder или плъгина на Амиго Стайл.

Данните са реални, свалени на 29 ноември 2026 (Europe/Sofia):

- Еконт: 569 офиса и 55 еконтомата, от публичния метод `Nomenclatures/getOffices`. Пропуснати са мобилни станции и логистични центрове (ЛЛЦ/НЛЦ).
- Спиди: 459 офиса и 955 автомата, от официалната карта `services.speedy.bg/officesmap_v2` и `getOfficeDetails.php`. Служебното API на Спиди иска потребител и парола; за сегашния списък не са нужни.

Готовите файлове за чекаута се сервират от jsDelivr, закачени за конкретен commit (стабилен кеш):

- `https://cdn.jsdelivr.net/gh/misaltaeu-netizen/bg-courier-locator@0f05c7dcda5ce88514f478366f2d9f2c201ee0fb/locator.js`
- `https://cdn.jsdelivr.net/gh/misaltaeu-netizen/bg-courier-locator@0f05c7dcda5ce88514f478366f2d9f2c201ee0fb/locator.css`
- `https://cdn.jsdelivr.net/gh/misaltaeu-netizen/bg-courier-locator@0f05c7dcda5ce88514f478366f2d9f2c201ee0fb/data/offices.json`

Точният PIN (SHA на commit) е в `snippet.html` и `PASTE.md`. Не ползвай `@main`: jsDelivr го кешира дълго и може да сервира стар файл.

Как се подновява списъкът или кодът:

1. Обнови файловете и ги качи в това хранилище.
2. Копирай новия commit SHA.
3. Смени PIN в `snippet.html` и `PASTE.md` и качи и тях.
4. В ConvertBuilder CODE PRO смени същия PIN в трите адреса.
5. По желание изчисти кеша: `https://purge.jsdelivr.net/gh/misaltaeu-netizen/bg-courier-locator@0f05c7dcda5ce88514f478366f2d9f2c201ee0fb/locator.js` (и същото за css и json).

Инструкции за залепване: `PASTE.md`. Обновяване на данните: `python3 refresh.py`.
