const socket = io();

const createButton = document.getElementById("createRoom");
const joinButton = document.getElementById("joinRoom");
const connectButton = document.getElementById("connectRoom");

const joinForm = document.getElementById("joinForm");
const roomInput = document.getElementById("roomInput");
const message = document.getElementById("message");

// Создание комнаты
createButton.addEventListener("click", () => {
    socket.emit("create-room");
    message.textContent = "Создаём комнату...";
});

// Показать форму подключения
joinButton.addEventListener("click", () => {
    joinForm.classList.remove("hidden");
});

// Подключение к комнате
connectButton.addEventListener("click", () => {
    const roomId = roomInput.value.trim();

    if (!roomId) {
        message.textContent = "Введите код комнаты";
        return;
    }

    socket.emit("join-room", roomId);
    message.textContent = "Подключаемся...";
});

// Комната создана
socket.on("room-created", (roomId) => {
    window.location.href = `/room.html?id=${roomId}`;
});

// Успешное подключение
socket.on("room-joined", (data) => {
    window.location.href = `/room.html?id=${data.roomId}`;
});

// Ошибка
socket.on("room-error", (error) => {
    message.textContent = error;
});