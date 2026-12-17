const FIRESTORE_URL = 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
const AUTH_URL = 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
let currentUser = null;
let orderGame = null;
const ADMIN_EMAIL = 'admin@mail.ru';
let currentGames = [];
let gamesLoaded = false;

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, function (char) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
}

function formatPrice(value) {
    return value == null || value === '' ? '—' : Number(value).toLocaleString('ru-RU') + ' ₽';
}

function whenFirebaseReady(callback) {
    if (window.firebaseReady) {
        callback();
    } else {
        setTimeout(function () {
            whenFirebaseReady(callback);
        }, 100);
    }
}

function isAdmin(user) {
    return !!user && user.email === ADMIN_EMAIL;
}

function showSkeletons(count = 3) {
    const container = document.getElementById('games-container');
    container.innerHTML = '';
    for (let i = 0; i < count; i++) {
        const skeleton = document.createElement('div');
        skeleton.className = 'skeleton-card';
        skeleton.innerHTML = `
            <div class="skeleton skeleton-image"></div>
            <div class="skeleton skeleton-title"></div>
            <div class="skeleton skeleton-text"></div>
            <div class="skeleton skeleton-text"></div>
        `;
        container.appendChild(skeleton);
    }
}

function fillGenreFilter() {
    const select = document.getElementById('genre-filter');
    const current = select.value;
    while (select.options.length > 1) {
        select.remove(1);
    }
    const genres = [...new Set(currentGames.map(function (game) { return game.genre; }))].filter(Boolean).sort();
    genres.forEach(function (genre) {
        select.add(new Option(genre, genre));
    });
    select.value = current;
}

function applyFilters() {
    const searchText = document.getElementById('search-input').value.toLowerCase().trim();
    const genreFilter = document.getElementById('genre-filter').value;
    const ratingFilter = parseFloat(document.getElementById('rating-filter').value) || 0;
    const sortFilter = document.getElementById('sort-filter').value;
    let filtered = [...currentGames];

    if (searchText) {
        filtered = filtered.filter(function (g) {
            return String(g.title).toLowerCase().includes(searchText) ||
                String(g.genre).toLowerCase().includes(searchText);
        });
    }
    if (genreFilter) {
        filtered = filtered.filter(function (g) { return g.genre === genreFilter; });
    }
    if (ratingFilter > 0) {
        filtered = filtered.filter(function (g) { return parseFloat(g.rating) >= ratingFilter; });
    }

    switch (sortFilter) {
        case 'rating-desc':
            filtered.sort(function (a, b) { return parseFloat(b.rating) - parseFloat(a.rating); });
            break;
        case 'rating-asc':
            filtered.sort(function (a, b) { return parseFloat(a.rating) - parseFloat(b.rating); });
            break;
        case 'title-asc':
            filtered.sort(function (a, b) { return String(a.title).localeCompare(String(b.title)); });
            break;
        case 'title-desc':
            filtered.sort(function (a, b) { return String(b.title).localeCompare(String(a.title)); });
            break;
    }

    document.getElementById('results-count').textContent = `Найдено: ${filtered.length}`;
    renderGames(filtered);
}

function refreshGames() {
    applyFilters();
    updateAdminPanel();
}

function renderGames(games) {
    const container = document.getElementById('games-container');
    container.innerHTML = '';

    if (games.length === 0) {
        container.innerHTML = '<p>Пока нет игр в базе данных</p>';
        return;
    }

    games.forEach(function (game) {
        const card = document.createElement('div');
        card.className = 'game-card';
        card.setAttribute('data-id', game.id);
        card.innerHTML = `
            <img src="${escapeHtml(game.imageUrl) || 'logo.png'}" alt="${escapeHtml(game.title)}" class="game-image">
            <h3 class="game-title">${escapeHtml(game.title)}</h3>
            <p class="game-short">Жанр: ${escapeHtml(game.genre)}</p>
            <p class="game-rating">Рейтинг: ${escapeHtml(game.rating)}/10</p>
            <p class="game-price">Цена: ${formatPrice(game.price)}</p>
            ${currentUser && !isAdmin(currentUser) ? `<button class="buy-btn" data-id="${game.id}">Купить</button>` : ''}
        `;
        container.appendChild(card);
    });
    attachCardHandlers();
}

async function loadGames() {
    const container = document.getElementById('games-container');
    showSkeletons();
    try {
        const { collection, getDocs } = await import(FIRESTORE_URL);
        const querySnapshot = await getDocs(collection(window.db, 'games'));
        const games = [];
        querySnapshot.forEach(function (doc) {
            games.push({ id: doc.id, ...doc.data() });
        });
        console.log('Загружено игр:', games.length);
        currentGames = games;
        gamesLoaded = true;
        fillGenreFilter();
        refreshGames();
        fillGameSelects(games);
    } catch (error) {
        console.error('Ошибка загрузки:', error);
        container.innerHTML = `<p>Ошибка загрузки: ${escapeHtml(error.message)}</p>`;
    }
}

document.addEventListener('DOMContentLoaded', function () {
    if (document.getElementById('games-container')) {
        whenFirebaseReady(loadGames);
    }
});

document.addEventListener('DOMContentLoaded', function () {
    const addForm = document.getElementById('add-game-form');
    if (addForm) {
        addForm.addEventListener('submit', async function (event) {
            event.preventDefault();
            const title = document.getElementById('title').value.trim();
            const genre = document.getElementById('genre').value.trim();
            const rating = parseFloat(document.getElementById('rating').value);
            const price = parseFloat(document.getElementById('price').value);
            const imageUrl = document.getElementById('imageUrl').value.trim();
            if (!title || !genre || isNaN(rating) || isNaN(price)) {
                alert('Заполните все обязательные поля!');
                return;
            }
            try {
                const { collection, addDoc, serverTimestamp } = await import(FIRESTORE_URL);
                await addDoc(collection(window.db, 'games'), {
                    title: title,
                    genre: genre,
                    rating: rating,
                    price: price,
                    imageUrl: imageUrl,
                    createdAt: serverTimestamp()
                });
                console.log('Игра добавлена!');
                alert('Игра успешно добавлена!');
                addForm.reset();
                loadGames();
            } catch (error) {
                console.error('Ошибка добавления:', error);
                alert('Ошибка при добавлении: ' + error.message);
            }
        });
    }
});

async function deleteGame(id) {
    const confirmed = confirm('Вы уверены, что хотите удалить эту игру?');
    if (!confirmed) {
        return;
    }
    try {
        const { doc, deleteDoc } = await import(FIRESTORE_URL);
        await deleteDoc(doc(window.db, 'games', id));
        console.log('Игра удалена!');
        const removedCard = document.querySelector('.game-card[data-id="' + id + '"]');
        if (removedCard) {
            removedCard.classList.add('removing');
        }
        alert('Игра успешно удалена!');
        setTimeout(loadGames, 400);
    } catch (error) {
        console.error('Ошибка удаления:', error);
        alert('Ошибка при удалении: ' + error.message);
    }
}

async function openEditModal(id) {
    try {
        const { doc, getDoc } = await import(FIRESTORE_URL);
        const docSnap = await getDoc(doc(window.db, 'games', id));
        if (!docSnap.exists()) {
            alert('Игра не найдена');
            return;
        }
        const game = docSnap.data();
        document.getElementById('edit-id').value = id;
        document.getElementById('edit-title').value = game.title || '';
        document.getElementById('edit-genre').value = game.genre || '';
        document.getElementById('edit-rating').value = game.rating || 0;
        document.getElementById('edit-price').value = game.price || 0;
        document.getElementById('edit-imageUrl').value = game.imageUrl || '';
        document.getElementById('edit-modal').classList.add('active');
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка загрузки данных: ' + error.message);
    }
}

function attachCardHandlers() {
    document.querySelectorAll('.delete-btn').forEach(function (button) {
        button.addEventListener('click', function (event) {
            event.stopPropagation();
            deleteGame(button.getAttribute('data-id'));
        });
    });
    document.querySelectorAll('.edit-btn').forEach(function (button) {
        button.addEventListener('click', function (event) {
            event.stopPropagation();
            openEditModal(button.getAttribute('data-id'));
        });
    });
    document.querySelectorAll('.buy-btn').forEach(function (button) {
        button.addEventListener('click', function (event) {
            event.stopPropagation();
            openOrderModal(button.getAttribute('data-id'));
        });
    });
}

document.addEventListener('DOMContentLoaded', function () {
    const editForm = document.getElementById('edit-form');
    if (!editForm) {
        return;
    }
    const modal = document.getElementById('edit-modal');
    const cancelBtn = document.getElementById('cancel-edit');

    editForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const id = document.getElementById('edit-id').value;
        const title = document.getElementById('edit-title').value.trim();
        const genre = document.getElementById('edit-genre').value.trim();
        const rating = parseFloat(document.getElementById('edit-rating').value);
        const price = parseFloat(document.getElementById('edit-price').value);
        const imageUrl = document.getElementById('edit-imageUrl').value.trim();

        if (!title || !genre || isNaN(rating) || isNaN(price)) {
            alert('Заполните все обязательные поля!');
            return;
        }

        try {
            const { doc, updateDoc } = await import(FIRESTORE_URL);
            await updateDoc(doc(window.db, 'games', id), {
                title: title,
                genre: genre,
                rating: rating,
                price: price,
                imageUrl: imageUrl
            });
            console.log('Игра обновлена!');
            alert('Игра успешно обновлена!');
            modal.classList.remove('active');
            editForm.reset();
            loadGames();
        } catch (error) {
            console.error('Ошибка обновления:', error);
            alert('Ошибка при обновлении: ' + error.message);
        }
    });

    cancelBtn.addEventListener('click', function () {
        modal.classList.remove('active');
        editForm.reset();
    });

    modal.addEventListener('click', function (event) {
        if (event.target === modal) {
            modal.classList.remove('active');
            editForm.reset();
        }
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && modal.classList.contains('active')) {
            modal.classList.remove('active');
            editForm.reset();
        }
    });
});

document.addEventListener('DOMContentLoaded', function () {
    const loginBtn = document.getElementById('login-btn');
    const authModal = document.getElementById('auth-modal');
    const modalClose = document.getElementById('modal-close');

    loginBtn.addEventListener('click', function () {
        authModal.classList.add('active');
    });

    modalClose.addEventListener('click', function () {
        authModal.classList.remove('active');
    });

    authModal.addEventListener('click', function (event) {
        if (event.target === authModal) {
            authModal.classList.remove('active');
        }
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && authModal.classList.contains('active')) {
            authModal.classList.remove('active');
        }
    });

    const tabs = document.querySelectorAll('.auth-tab');
    tabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
            tabs.forEach(function (t) { t.classList.remove('active'); });
            tab.classList.add('active');
            document.querySelectorAll('.auth-form').forEach(function (form) {
                form.classList.remove('active');
            });
            document.getElementById(tab.getAttribute('data-tab') + '-form').classList.add('active');
        });
    });

    const registerForm = document.getElementById('register-form');
    registerForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const name = document.getElementById('register-name').value.trim();
        const email = document.getElementById('register-email').value.trim();
        const password = document.getElementById('register-password').value;
        try {
            const { createUserWithEmailAndPassword, updateProfile } = await import(AUTH_URL);
            const userCredential = await createUserWithEmailAndPassword(window.auth, email, password);
            await updateProfile(userCredential.user, { displayName: name });
            console.log('Регистрация успешна:', userCredential.user.email);
            alert('Вы успешно зарегистрированы!');
            registerForm.reset();
            authModal.classList.remove('active');
            document.getElementById('user-display-name').textContent = name;
        } catch (error) {
            console.error('Ошибка регистрации:', error);
            handleAuthError(error);
        }
    });

    const loginForm = document.getElementById('login-form');
    loginForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        try {
            const { signInWithEmailAndPassword } = await import(AUTH_URL);
            const userCredential = await signInWithEmailAndPassword(window.auth, email, password);
            console.log('Вход выполнен:', userCredential.user.email);
            alert('Вы успешно вошли!');
            loginForm.reset();
            authModal.classList.remove('active');
        } catch (error) {
            console.error('Ошибка входа:', error);
            handleAuthError(error);
        }
    });

    document.getElementById('logout-btn').addEventListener('click', async function () {
        try {
            const { signOut } = await import(AUTH_URL);
            await signOut(window.auth);
            console.log('Выход выполнен');
            alert('Вы вышли из аккаунта');
            if (window.location.hash === '#admin-panel') {
                window.location.href = 'Игры.html';
            }
        } catch (error) {
            console.error('Ошибка выхода:', error);
        }
    });

    whenFirebaseReady(trackAuthStateForModal);
});

async function trackAuthStateForModal() {
    const { onAuthStateChanged } = await import(AUTH_URL);
    onAuthStateChanged(window.auth, function (user) {
        currentUser = user;
        const loginBtn = document.getElementById('login-btn');
        const userMenu = document.getElementById('user-menu');
        if (user) {
            console.log('Пользователь авторизован:', user.email);
            loginBtn.style.display = 'none';
            userMenu.style.display = 'flex';
            document.getElementById('user-display-name').textContent =
                user.displayName || user.email.split('@')[0];
        } else {
            console.log('Пользователь не авторизован');
            loginBtn.style.display = 'block';
            userMenu.style.display = 'none';
        }
        if (gamesLoaded) {
            refreshGames();
        } else {
            updateAdminPanel();
        }
    });
}

function handleAuthError(error) {
    switch (error.code) {
        case 'auth/email-already-in-use':
            alert('Этот email уже используется');
            break;
        case 'auth/invalid-email':
            alert('Неверный формат email');
            break;
        case 'auth/weak-password':
            alert('Пароль слишком простой (мин. 6 символов)');
            break;
        case 'auth/user-not-found':
            alert('Пользователь не найден');
            break;
        case 'auth/wrong-password':
            alert('Неверный пароль');
            break;
        case 'auth/invalid-credential':
            alert('Неверный email или пароль');
            break;
        default:
            alert('Ошибка: ' + error.message);
    }
}

async function openOrderModal(id) {
    if (!currentUser || isAdmin(currentUser)) {
        return;
    }
    try {
        const { doc, getDoc } = await import(FIRESTORE_URL);
        const docSnap = await getDoc(doc(window.db, 'games', id));
        if (!docSnap.exists()) {
            alert('Игра не найдена');
            return;
        }
        orderGame = { id: id, ...docSnap.data() };
        document.getElementById('order-game-title').textContent = orderGame.title + ' — ' + formatPrice(orderGame.price);
        document.getElementById('order-modal').classList.add('active');
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Ошибка загрузки данных: ' + error.message);
    }
}

document.addEventListener('DOMContentLoaded', function () {
    const orderForm = document.getElementById('order-form');
    if (!orderForm) {
        return;
    }
    const orderModal = document.getElementById('order-modal');

    orderForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const address = document.getElementById('order-address').value.trim();
        const phone = document.getElementById('order-phone').value.trim();

        if (!address || !phone) {
            alert('Введите адрес и телефон!');
            return;
        }

        try {
            const { collection, addDoc, serverTimestamp } = await import(FIRESTORE_URL);
            await addDoc(collection(window.db, 'orders'), {
                gameId: orderGame.id,
                gameTitle: orderGame.title,
                price: orderGame.price || 0,
                buyerId: currentUser.uid,
                buyerEmail: currentUser.email,
                address: address,
                phone: phone,
                status: 'new',
                createdAt: serverTimestamp()
            });
            console.log('Заказ оформлен!');
            alert('Заказ оформлен!');
            orderForm.reset();
            orderModal.classList.remove('active');
        } catch (error) {
            console.error('Ошибка заказа:', error);
            alert('Ошибка при оформлении заказа: ' + error.message);
        }
    });

    document.getElementById('cancel-order').addEventListener('click', function () {
        orderModal.classList.remove('active');
        orderForm.reset();
    });

    orderModal.addEventListener('click', function (event) {
        if (event.target === orderModal) {
            orderModal.classList.remove('active');
            orderForm.reset();
        }
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && orderModal.classList.contains('active')) {
            orderModal.classList.remove('active');
            orderForm.reset();
        }
    });
});

function fillGameSelects(games) {
    ['game-title', 'leaderboard-game-filter'].forEach(function (id) {
        const select = document.getElementById(id);
        const current = select.value;
        while (select.options.length > 1) {
            select.remove(1);
        }
        games.forEach(function (game) {
            select.add(new Option(game.title, game.title));
        });
        select.value = current;
    });
}

async function loadLeaderboard(gameFilter) {
    const tbody = document.getElementById('leaderboard-body');
    tbody.innerHTML = '<tr><td colspan="4" style="text-align: center;">Загрузка...</td></tr>';
    try {
        const { collection, query, orderBy, limit, where, getDocs } = await import(FIRESTORE_URL);
        let q;
        if (gameFilter) {
            q = query(
                collection(window.db, 'scores'),
                where('gameTitle', '==', gameFilter),
                orderBy('score', 'desc'),
                limit(10)
            );
        } else {
            q = query(
                collection(window.db, 'scores'),
                orderBy('score', 'desc'),
                limit(10)
            );
        }
        const querySnapshot = await getDocs(q);
        const scores = [];
        querySnapshot.forEach(function (doc) {
            scores.push(doc.data());
        });
        console.log('Загружено рекордов:', scores.length);
        renderLeaderboard(scores);
    } catch (error) {
        console.error('Ошибка загрузки лидерборда:', error);
        if (error.message && error.message.includes('index')) {
            tbody.innerHTML = `
                <tr><td colspan="4" style="text-align: center; color: #ff6b4a;">
                    Требуется создать индекс в Firestore.<br>
                    Проверь консоль (F12) и перейди по ссылке.
                </td></tr>
            `;
        } else {
            tbody.innerHTML = `
                <tr><td colspan="4" style="text-align: center; color: #ff6b4a;">
                    Ошибка загрузки: ${escapeHtml(error.message)}
                </td></tr>
            `;
        }
    }
}

function renderLeaderboard(scores) {
    const tbody = document.getElementById('leaderboard-body');
    if (scores.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align: center;">Пока нет рекордов</td></tr>';
        return;
    }
    const medals = ['', '', ''];
    tbody.innerHTML = '';
    scores.forEach(function (score, index) {
        const tr = document.createElement('tr');
        const place = index < 3 ? medals[index] + ' ' + (index + 1) : index + 1;
        tr.innerHTML = `
            <td><strong>${place}</strong></td>
            <td>${escapeHtml(score.playerName)}</td>
            <td><strong>${Number(score.score).toLocaleString()}</strong></td>
            <td>${escapeHtml(score.gameTitle)}</td>
        `;
        tbody.appendChild(tr);
    });
}

document.addEventListener('DOMContentLoaded', function () {
    const scoreForm = document.getElementById('score-form');
    if (!scoreForm) {
        return;
    }
    scoreForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const playerName = document.getElementById('player-name').value.trim();
        const score = parseInt(document.getElementById('player-score').value);
        const gameTitle = document.getElementById('game-title').value;

        if (!playerName || isNaN(score) || !gameTitle) {
            alert('Заполните все поля!');
            return;
        }

        try {
            const { collection, addDoc } = await import(FIRESTORE_URL);
            await addDoc(collection(window.db, 'scores'), {
                playerName: playerName,
                score: score,
                gameTitle: gameTitle,
                createdAt: new Date()
            });
            console.log('Рекорд добавлен!');
            alert('Рекорд успешно добавлен!');
            scoreForm.reset();
            loadLeaderboard(document.getElementById('leaderboard-game-filter').value);
        } catch (error) {
            console.error('Ошибка:', error);
            alert('Ошибка: ' + error.message);
        }
    });

    document.getElementById('leaderboard-game-filter').addEventListener('change', function () {
        loadLeaderboard(this.value);
    });

    whenFirebaseReady(function () {
        loadLeaderboard('');
    });
});

const ORDER_STATUSES = { new: 'Новый', paid: 'Оплачен', shipped: 'Отправлен', done: 'Выполнен' };

function updateAdminPanel() {
    const admin = isAdmin(currentUser);
    const navItem = document.getElementById('admin-nav-item');
    if (navItem) {
        navItem.style.display = admin ? 'list-item' : 'none';
    }
    const panel = document.getElementById('admin-panel');
    if (!panel) {
        return;
    }
    panel.style.display = admin ? 'block' : 'none';
    if (admin) {
        renderAdminGames();
        loadAdminData();
    }
}

function renderAdminGames() {
    const tbody = document.getElementById('admin-games-body');
    let totalRating = 0;
    currentGames.forEach(function (game) {
        totalRating += parseFloat(game.rating) || 0;
    });
    document.getElementById('stat-games').textContent = currentGames.length;
    document.getElementById('stat-avg').textContent =
        currentGames.length > 0 ? (totalRating / currentGames.length).toFixed(1) : 0;

    if (currentGames.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center;">Нет игр</td></tr>';
        return;
    }
    tbody.innerHTML = '';
    currentGames.forEach(function (game) {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><code>${game.id.substring(0, 8)}...</code></td>
            <td>${escapeHtml(game.title)}</td>
            <td>${escapeHtml(game.genre)}</td>
            <td> ${escapeHtml(game.rating)}</td>
            <td>${formatPrice(game.price)}</td>
            <td>
                <div class="admin-actions-cell">
                    <button class="mini-btn edit" data-id="${game.id}">Изменить</button>
                    <button class="mini-btn delete" data-id="${game.id}">Удалить</button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

async function loadAdminData() {
    const tbody = document.getElementById('orders-body');
    try {
        const { collection, query, orderBy, getDocs } = await import(FIRESTORE_URL);
        const scoresSnapshot = await getDocs(collection(window.db, 'scores'));
        document.getElementById('stat-scores').textContent = scoresSnapshot.size;
        const ordersSnapshot = await getDocs(query(collection(window.db, 'orders'), orderBy('createdAt', 'desc')));
        document.getElementById('stat-orders').textContent = ordersSnapshot.size;

        if (ordersSnapshot.size === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center;">Заказов пока нет</td></tr>';
            return;
        }
        tbody.innerHTML = '';
        ordersSnapshot.forEach(function (doc) {
            const order = doc.data();
            const date = order.createdAt && order.createdAt.toDate ? order.createdAt.toDate().toLocaleString('ru-RU') : '—';
            const options = Object.keys(ORDER_STATUSES).map(function (key) {
                return `<option value="${key}"${order.status === key ? ' selected' : ''}>${ORDER_STATUSES[key]}</option>`;
            }).join('');
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${date}</td>
                <td>${escapeHtml(order.gameTitle)}</td>
                <td>${formatPrice(order.price)}</td>
                <td>${escapeHtml(order.buyerEmail)}</td>
                <td>${escapeHtml(order.phone)}<br>${escapeHtml(order.address)}</td>
                <td><select class="status-select" data-id="${doc.id}">${options}</select></td>
            `;
            tbody.appendChild(tr);
        });
    } catch (error) {
        console.error('❌ Ошибка загрузки данных админ-панели:', error);
        tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: #ff6b4a;">Ошибка: ${escapeHtml(error.message)}</td></tr>`;
    }
}

function exportToCSV() {
    let csv = 'ID,Название,Жанр,Рейтинг,Цена,Картинка\n';
    currentGames.forEach(function (game) {
        csv += `"${game.id}","${game.title}","${game.genre}","${game.rating}","${game.price ?? ''}","${game.imageUrl || ''}"\n`;
    });
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'games_' + new Date().toISOString().slice(0, 10) + '.csv';
    link.click();
    console.log('✅ Экспорт завершён');
}

document.addEventListener('DOMContentLoaded', function () {
    if (!document.getElementById('admin-games-body')) {
        return;
    }
    document.getElementById('admin-games-body').addEventListener('click', function (event) {
        const editBtn = event.target.closest('.mini-btn.edit');
        const deleteBtn = event.target.closest('.mini-btn.delete');
        if (editBtn) {
            openEditModal(editBtn.getAttribute('data-id'));
        }
        if (deleteBtn) {
            deleteGame(deleteBtn.getAttribute('data-id'));
        }
    });

    document.getElementById('orders-body').addEventListener('change', async function (event) {
        const select = event.target.closest('.status-select');
        if (!select) {
            return;
        }
        try {
            const { doc, updateDoc } = await import(FIRESTORE_URL);
            await updateDoc(doc(window.db, 'orders', select.getAttribute('data-id')), { status: select.value });
            console.log('✅ Статус заказа обновлён');
        } catch (error) {
            console.error('❌ Ошибка:', error);
            alert('❌ Ошибка: ' + error.message);
        }
    });

    document.getElementById('export-csv').addEventListener('click', exportToCSV);
    document.getElementById('refresh-btn').addEventListener('click', loadGames);
});

document.addEventListener('DOMContentLoaded', function () {
    if (!document.getElementById('search-input')) {
        return;
    }
    document.getElementById('search-input').addEventListener('input', applyFilters);
    document.getElementById('genre-filter').addEventListener('change', applyFilters);
    document.getElementById('rating-filter').addEventListener('input', applyFilters);
    document.getElementById('sort-filter').addEventListener('change', applyFilters);
    document.getElementById('reset-filters').addEventListener('click', function () {
        document.getElementById('search-input').value = '';
        document.getElementById('genre-filter').value = '';
        document.getElementById('rating-filter').value = '';
        document.getElementById('sort-filter').value = 'default';
        applyFilters();
    });
});

document.addEventListener('DOMContentLoaded', function () {
    const burgerToggle = document.getElementById('burger-toggle');
    const navItems = document.querySelectorAll('.main-nav a, .main-nav button');
    navItems.forEach(function (item) {
        item.addEventListener('click', function () {
            burgerToggle.checked = false;
        });
    });
});
