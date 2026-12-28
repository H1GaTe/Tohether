const socket = io();

const params = new URLSearchParams(window.location.search);
const roomId = params.get("id");

// Элементы
const video = document.getElementById("videoPlayer");
const videoUrl = document.getElementById("videoUrl");

const loadButton = document.getElementById("loadVideo");
const copyButton = document.getElementById("copyButton");

const placeholder = document.getElementById("videoPlaceholder");

const roomCode = document.getElementById("roomCode");
const roomStatus = document.getElementById("roomStatus");

const participantsCount = document.getElementById("participantsCount");
const membersList = document.getElementById("membersList");

// Имя пользователя
let userName = localStorage.getItem("together_username");

if (!userName) {

    userName = prompt("Как тебя зовут?");

    if (!userName || !userName.trim()) {
        userName = "Гость";
    }

    userName = userName.trim().slice(0, 25);

    localStorage.setItem("together_username", userName);

}

roomCode.textContent = roomId || "Ошибка";

let updating = false;
let currentUrl = "";

// Подключение
socket.on("connect", () => {

    if (!roomId) return;

    socket.emit("join-room", {
        roomId,
        name: userName
    });

});

// Получение комнаты
socket.on("room-joined", ({ state }) => {

    if (state.videoUrl) {
        setVideo(state.videoUrl, state.currentTime);
    }

    roomStatus.textContent = "Вы подключены к комнате";

});

// Загрузка видео
function setVideo(url, time = 0) {

    updating = true;

    currentUrl = url;

    video.src = url;
    video.classList.add("active");

    placeholder.style.display = "none";

    video.onloadedmetadata = () => {

        video.currentTime = time;

        updating = false;

    };

    video.onerror = () => {

        updating = false;

        roomStatus.textContent = "Не удалось загрузить видео";

    };

}

// Отправка обновления
function sendUpdate(state) {

    socket.emit("video-update", {
        roomId,
        state
    });

}

// Добавление видео
loadButton.addEventListener("click", () => {

    const url = videoUrl.value.trim();

    try {

        const parsedUrl = new URL(url);

        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
            throw new Error();
        }

    } catch {

        roomStatus.textContent = "Некорректная ссылка";
        return;

    }

    setVideo(url);

    sendUpdate({
        videoUrl: url,
        currentTime: 0,
        playing: false
    });

});

// Воспроизведение
video.addEventListener("play", () => {

    if (updating) return;

    sendUpdate({
        playing: true,
        currentTime: video.currentTime
    });

});

// Пауза
video.addEventListener("pause", () => {

    if (updating) return;

    sendUpdate({
        playing: false,
        currentTime: video.currentTime
    });

});

// Перемотка
video.addEventListener("seeked", () => {

    if (updating) return;

    sendUpdate({
        currentTime: video.currentTime
    });

});

// Получение обновлений видео
socket.on("video-update", (state) => {

    updating = true;

    if (state.videoUrl && state.videoUrl !== currentUrl) {

        setVideo(state.videoUrl, state.currentTime || 0);

    } else if (
        state.currentTime !== undefined &&
        Math.abs(video.currentTime - state.currentTime) > 1
    ) {

        video.currentTime = state.currentTime;

    }

    if (state.playing === true) {

        video.play().catch(() => {
            roomStatus.textContent = "Нажмите Play для продолжения";
        });

    }

    if (state.playing === false) {
        video.pause();
    }

    setTimeout(() => {
        updating = false;
    }, 300);

});

// Количество участников
socket.on("participants-update", (count) => {

    participantsCount.textContent =
        `${count} ${count === 1 ? "участник" : "участников"}`;

});

// Список участников
socket.on("members-update", (members) => {

    membersList.innerHTML = "";

    if (members.length === 0) {

        membersList.innerHTML =
            '<p class="members-empty">Пока никого нет</p>';

        return;

    }

    members.forEach((member) => {

        const card = document.createElement("div");
        card.className = "member-card";

        const avatar = document.createElement("div");
        avatar.className = "member-avatar";

        avatar.textContent = member.name.charAt(0).toUpperCase();

        const info = document.createElement("div");

        const name = document.createElement("div");
        name.className = "member-name";

        name.textContent =
            member.id === socket.id
                ? member.name + " (Вы)"
                : member.name;

        const status = document.createElement("div");
        status.className = "member-status";
        status.textContent = "● В сети";

        info.append(name, status);

        card.append(avatar, info);

        membersList.appendChild(card);

    });

});

// Ошибка комнаты
socket.on("room-error", (error) => {

    roomStatus.textContent = error;

});

// Копирование приглашения
copyButton.addEventListener("click", async () => {

    const invitation =
        `${window.location.origin}/room.html?id=${roomId}`;

    try {

        await navigator.clipboard.writeText(invitation);

        copyButton.textContent = "Скопировано!";

    } catch {

        roomStatus.textContent = "Не удалось скопировать ссылку";

    }

});

// ЧАТ

const chatInput = document.getElementById("chatInput");
const sendMessage = document.getElementById("sendMessage");
const chatMessages = document.getElementById("chatMessages");

function sendChatMessage() {

    const text = chatInput.value.trim();

    if (!text) return;

    socket.emit("chat-message", {
        roomId,
        text
    });

    chatInput.value = "";

}

sendMessage.addEventListener("click", sendChatMessage);

chatInput.addEventListener("keydown", (event) => {

    if (event.key === "Enter") {
        sendChatMessage();
    }

});

socket.on("chat-message", (message) => {

    const emptyMessage = chatMessages.querySelector(".chat-empty");

    if (emptyMessage) emptyMessage.remove();

    const element = document.createElement("div");

    element.className = "chat-message";

    if (message.id === socket.id) {
        element.classList.add("own");
    }

    const author = document.createElement("div");
    author.className = "chat-author";
    author.textContent = message.name || "Гость";

    const text = document.createElement("div");
    text.className = "chat-text";
    text.textContent = message.text;

    const time = document.createElement("div");
    time.className = "chat-time";
    time.textContent = message.time;

    element.append(author, text, time);

    chatMessages.appendChild(element);

    chatMessages.scrollTop = chatMessages.scrollHeight;

});