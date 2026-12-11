"use strict";

// Находим элементы меню по CSS-классам. querySelector возвращает первый подходящий элемент.
const burger = document.querySelector(".header__burger");
const sidebar = document.querySelector(".sidebar");

// Общий скрипт подключён ко всем страницам: сначала проверяем наличие нужных элементов.
if (burger && sidebar) {
    // Классы ready включают скрытие мобильного меню только при работающем JavaScript.
    burger.classList.add("header__burger_ready");
    sidebar.classList.add("sidebar_ready");
    // Одна функция синхронизирует вид меню, блокировку прокрутки и ARIA-атрибуты для доступности.
    const setMenuState = (isOpen, restoreFocus = false) => {
        sidebar.classList.toggle("sidebar_open", isOpen);
        document.body.classList.toggle("menu-open", isOpen);
        burger.setAttribute("aria-expanded", String(isOpen));
        burger.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
        if (restoreFocus) burger.focus();
    };
    // Обработчик события click переключает открытое/закрытое состояние.
    burger.addEventListener("click", () => {
        setMenuState(burger.getAttribute("aria-expanded") !== "true");
    });
    document.addEventListener("keydown", (event) => {
        if (
            event.key === "Tab" &&
            window.innerWidth < 768 &&
            burger.getAttribute("aria-expanded") === "true"
        ) {
            // Tab и Shift+Tab перемещают фокус по кругу внутри открытого меню, не уводя его за меню.
            const targets = [burger, ...sidebar.querySelectorAll("a[href]")];
            const first = targets[0];
            const last = targets[targets.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
        // Escape закрывает меню и возвращает фокус на кнопку открытия.
        if (event.key === "Escape" && burger.getAttribute("aria-expanded") === "true") {
            setMenuState(false, true);
        }
    });
    // Щелчок вне меню или переход по ссылке закрывает его.
    document.addEventListener("click", (event) => {
        if (!sidebar.contains(event.target) && !burger.contains(event.target)) setMenuState(false);
    });
    sidebar
        .querySelectorAll("a")
        .forEach((link) => link.addEventListener("click", () => setMenuState(false)));
    // При переходе к широкой версии убираем мобильное состояние меню.
    window.matchMedia("(min-width: 768px)").addEventListener("change", () => setMenuState(false));
    window.addEventListener("resize", () => {
        if (window.innerWidth >= 768) setMenuState(false);
    });
}

// Форма регистрации есть только в Contacts. namedItem ищет её по атрибуту name.
const registration = document.forms.namedItem("registration");
if (registration) {
    const password = registration.elements.namedItem("password");
    const confirmation = registration.elements.namedItem("password_confirm");
    const error = document.getElementById("confirm-error");
    // Дополняем HTML-проверку: сравниваем пароль и подтверждение после каждого ввода.
    const checkPasswords = () => {
        const mismatch = confirmation.value !== "" && password.value !== confirmation.value;
        // Непустое сообщение блокирует проверку формы; пустая строка снимает эту ошибку.
        confirmation.setCustomValidity(mismatch ? "Passwords must match." : "");
        confirmation.setAttribute("aria-invalid", String(mismatch));
        error.textContent = mismatch ? "Passwords must match." : "";
    };
    password.addEventListener("input", checkPasswords);
    confirmation.addEventListener("input", checkPasswords);
}

const feedback = document.forms.namedItem("feedback");

// Server authentication: serve this site through http://127.0.0.1:3000.
const authForms = document.querySelectorAll('form[data-auth]');
if (authForms.length) {
    const panel = document.getElementById('account-panel');
    const summary = document.getElementById('account-summary');
    const logout = document.getElementById('logout-button');
    const showUser = (user) => {
        authForms.forEach(form => { form.querySelector('.form__status').textContent = ''; });
        updateFeedbackUser(user);
        window.dispatchEvent(new Event('gallery-auth-change'));
        if(user&&location.pathname==='/account.html'){history.replaceState(null,'','/account.html'+(/^#(?:order-|orders-)/.test(location.hash)?location.hash:''));location.reload();return;}
        panel.hidden = !user;
        summary.textContent = user ? `Signed in as ${user.name} (${user.email}).` : '';
        document.forms.namedItem('login').hidden = Boolean(user);
        document.forms.namedItem('registration').hidden = Boolean(user);
    };
    const request = async (url, data) => {
        const response = await fetch(url, {
            credentials: 'same-origin',
            ...(data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Request failed.');
        return result;
    };
    request('/api/profile').then(result => showUser(result.user)).catch(() => showUser(null));
    authForms.forEach(form => {
        const status = form.querySelector('.form__status');
        const button = form.querySelector('[type="submit"]');
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (!form.reportValidity()) return;
            const fields = Object.fromEntries(new FormData(form));
            fields.terms = form.elements.namedItem('terms')?.checked === true;
            fields.remember = form.elements.namedItem('remember')?.checked === true;
            if (new TextEncoder().encode(fields.password).length > 72) {
                status.textContent = 'This password is too long. Please use a shorter one.';
                return;
            }
            button.disabled = true;
            button.setAttribute('aria-busy', 'true');
            status.textContent = 'Please wait…';
            try {
                const result = await request(`/api/${form.dataset.auth}`, fields);
                form.reset();
                if (form.dataset.auth === 'login') showUser(result.user);
                else {
                    status.textContent = result.message;
                    document.forms.namedItem('login').elements.namedItem('email').value = fields.email;
                }
            } catch (error) {
                status.textContent = location.protocol === 'file:' ? 'Open this site at http://127.0.0.1:3000/contacts.html.' : error.message;
            } finally {
                form.querySelectorAll('[data-password-input]').forEach(input => { input.value = ''; input.type = 'password'; });
                form.querySelectorAll('.password-toggle').forEach(button => { button.textContent = 'Show'; button.setAttribute('aria-pressed', 'false'); });
                button.disabled = false;
                button.removeAttribute('aria-busy');
            }
        });
    });
    logout.addEventListener('click', async () => {
        logout.disabled = true;
        try { await request('/api/logout', {}); showUser(null); }
        catch (error) { summary.textContent = error.message; }
        finally { logout.disabled = false; }
    });
}

// A separate button reveals only its associated password field.
document.querySelectorAll('input[type="password"]').forEach(input => {
    input.dataset.passwordInput = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'password-field';
    input.before(wrapper);
    wrapper.append(input);
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'password-toggle';
    toggle.textContent = 'Show';
    toggle.setAttribute('aria-controls', input.id);
    const fieldLabel = document.querySelector(`label[for="${input.id}"]`).textContent.replace('*', '').trim();
    toggle.setAttribute('aria-label', `Show or hide ${fieldLabel.toLowerCase()}`);
    toggle.setAttribute('aria-pressed', 'false');
    toggle.addEventListener('click', () => {
        const visible = input.type === 'password';
        input.type = visible ? 'text' : 'password';
        toggle.textContent = visible ? 'Hide' : 'Show';
        toggle.setAttribute('aria-pressed', String(visible));
    });
    wrapper.append(toggle);
});

// Feedback is always attributed on the server to the signed-in account.
let feedbackUser = null;
function updateFeedbackUser(user) {
    feedbackUser = user;
    const form = document.forms.namedItem('feedback');
    if (!form) return;
    if(form.elements.namedItem('name'))form.elements.namedItem('name').value = user?.name || '';
    if(form.elements.namedItem('email'))form.elements.namedItem('email').value = user?.email || '';
    form.querySelector('[type="submit"]').disabled = !user;
    document.getElementById('feedback-access').hidden = Boolean(user);
    form.querySelector('.form__status').textContent = '';
}
if (feedback) {
    fetch('/api/profile',{credentials:'same-origin'}).then(async response=>updateFeedbackUser(response.ok?(await response.json()).user:null)).catch(()=>updateFeedbackUser(null));
    feedback.querySelector('[type="submit"]').disabled = true;
    feedback.addEventListener('submit', async event => {
        event.preventDefault();
        if (!feedbackUser || !feedback.reportValidity()) return;
        const button = feedback.querySelector('[type="submit"]');
        const status = feedback.querySelector('.form__status');
        const fields = Object.fromEntries(new FormData(feedback));
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
        status.textContent = 'Sending…';
        try {
            const response = await fetch('/api/feedback', {
                method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({message: fields.message, rating: fields.rating ? Number(fields.rating) : null, privacy: feedback.elements.namedItem('privacy').checked}),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Could not submit the review.');
            feedback.elements.namedItem('message').value = '';
            feedback.elements.namedItem('rating').value = '';
            status.textContent = result.message;
        } catch (error) { status.textContent = error.message; }
        finally { button.disabled = !feedbackUser; button.removeAttribute('aria-busy'); }
    });
}
