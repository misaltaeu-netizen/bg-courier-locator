# Как се слага локаторът в ConvertBuilder

Живият сайт не се пипа от това хранилище. Залепването става в CODE PRO на чекаута.

## Публични адреси (закачени за commit)

База:

`https://cdn.jsdelivr.net/gh/misaltaeu-netizen/bg-courier-locator@0f05c7dcda5ce88514f478366f2d9f2c201ee0fb/`

Файлове:

- `locator.js`
- `locator.css`
- `data/offices.json`

PIN е пълният SHA на commit, не `@main`. Така jsDelivr не сервира стар кеш. При обновяване: качи новите файлове, вземи новия SHA, смени PIN тук и в CODE PRO. По желание изчисти кеша с `https://purge.jsdelivr.net/gh/misaltaeu-netizen/bg-courier-locator@0f05c7dcda5ce88514f478366f2d9f2c201ee0fb/locator.js` (и същото за css и json).

## Залепи това в CODE PRO на чекаута, над формата

Цените са за Коледна кутия. За следваща фуния смени само `data-price-*`. Не пипай пиксела.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/misaltaeu-netizen/bg-courier-locator@0f05c7dcda5ce88514f478366f2d9f2c201ee0fb/locator.css">
<div id="bg-courier-locator"
  data-offices-url="https://cdn.jsdelivr.net/gh/misaltaeu-netizen/bg-courier-locator@0f05c7dcda5ce88514f478366f2d9f2c201ee0fb/data/offices.json"
  data-price-econt-office="3.50"
  data-price-econt-box="3.50"
  data-price-econt-address="4.50"
  data-price-speedy-office="3.00"
  data-price-speedy-box="3.00"
  data-price-speedy-address="4.00"
  data-days="1-3 работни дни"
  data-currency="€"></div>
<script src="https://cdn.jsdelivr.net/gh/misaltaeu-netizen/bg-courier-locator@0f05c7dcda5ce88514f478366f2d9f2c201ee0fb/locator.js" defer></script>
```

## Какво прави скриптът

- Показва табове „До офис“, „До автомат“, „До адрес“.
- Под всеки таб има карти за Еконт и Спиди, с цена и „1-3 работни дни“.
- При офис или автомат има търсачка „Напиши град, офис или адрес...“.
- При адрес: полета Град, Пощенски код, Адрес.
- Пълни нативните полета `shippingCity` и `shippingAddress` (офисът влиза като текст с куриер, тип, код, име и адрес).
- Ако има радио бутон за съответния метод, го избира.
- Скрива визуално свободните полета за град и адрес, но ги оставя в формата, за да се изпратят.
- Ако клиентът натисне „ЗАВЪРШИ ПОРЪЧКАТА“ без избор, показва червено съобщение и спира изпращането.

## Проверка преди реклами

Направи тестова поръчка от телефон:

1. Офис на Еконт в даден град: в поръчката се вижда куриер, офис и адрес.
2. Автомат на Спиди: също.
3. Доставка до адрес: град, код и улица.
4. Без избор бутонът не пуска поръчката.
5. Цените в картите са верните за тази фуния.
6. Наложеният платеж и бъмпът не са пипани.

## Обновяване на списъка

```bash
python3 refresh.py
```

После качи отново `data/offices.json` и смени PIN. Скриптът тегли официалните списъци. Не измисля офиси. Ако публичната карта на Спиди спре да работи, ползвай служебното им API с променливите `SPEEDY_USERNAME` и `SPEEDY_PASSWORD` (безплатен достъп от Спиди, не е платена услуга).
