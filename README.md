# Pirate Token Shop

## Описание

Веб-приложение для управления коллекцией игр о пиратах и морских приключениях с системой рейтингов и лидербордом.

## Технологии

- HTML5
- CSS3 (Flexbox, Grid, Media Queries)
- JavaScript (ES6+)
- Firebase (Firestore, Auth)
- GitHub Pages / Vercel / Netlify (деплой)

## Функционал

- Регистрация и вход
- CRUD игр
- Покупка игр: кнопка «Купить» у обычных аккаунтов, заказ записывается в коллекцию orders
- Заказы в админ-панели со сменой статуса
- Лидерборд (топ-10)
- Поиск и фильтры
- Админ-панель
- Адаптивный дизайн
- Анимации

## Структура

```
├── index.html
├── Игры.html
├── Контакты.html
├── site2.html
├── logo.png
├── css/
│   └── styles.css
└── js/
    └── script.js
```

## Firebase

Коллекции Firestore: `games` (title, genre, rating, price, imageUrl), `scores` (playerName, score, gameTitle) и `orders` (gameId, gameTitle, price, buyerId, buyerEmail, address, phone, status). Администратор определяется по email в js/script.js (`ADMIN_EMAIL`).

## Ссылки

- Сайт: вставить ссылку
- GitHub: вставить ссылку

## Автор

Фамилия Имя, группа

## Правила Firestore

Начиная с этой работы в проекте есть заказы, поэтому правила из лабораторной работы №13 нужно дополнить блоком для коллекции `orders`. Firestore → Rules → вставить и нажать Publish:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /games/{gameId} {
      allow read: if true;
      allow write: if request.auth != null && request.auth.token.email == 'admin@mail.ru';
    }
    match /scores/{scoreId} {
      allow read: if true;
      allow write: if request.auth != null;
    }
    match /orders/{orderId} {
      allow create: if request.auth != null && request.auth.token.email != 'admin@mail.ru' && request.resource.data.buyerId == request.auth.uid;
      allow read: if request.auth != null && (resource.data.buyerId == request.auth.uid || request.auth.token.email == 'admin@mail.ru');
      allow update, delete: if request.auth != null && request.auth.token.email == 'admin@mail.ru';
    }
  }
}
```

Заказ создаёт только вошедший обычный аккаунт (не администратор) и читает только свои заказы. Администратор видит все заказы и меняет статусы.
