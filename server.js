const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

// Поиск фильмов через TMDB
app.get("/api/movies/search", async (req, res) => {

    try {

        const query = String(req.query.query || "").trim();

        if (!query) {
            return res.status(400).json({
                error: "Введите название фильма"
            });
        }

        const response = await fetch(
            `https://api.themoviedb.org/3/search/movie?query=${encodeURIComponent(query)}&language=ru-RU`,
            {
                headers: {
                    Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
                    accept: "application/json"
                }
            }
        );

        if (!response.ok) {
            throw new Error(`TMDB error: ${response.status}`);
        }

        const data = await response.json();

        res.json(data.results);

    } catch (error) {

        console.error("Ошибка поиска фильмов:", error);

        res.status(500).json({
            error: "Не удалось выполнить поиск фильмов"
        });

    }

});

const rooms = {};

io.on("connection", (socket) => {

    console.log("Подключился:", socket.id);

    // Создание комнаты
    socket.on("create-room", () => {

        const roomId = Math.random().toString(36).substring(2, 8);

        rooms[roomId] = {
            videoUrl: "",
            playing: false,
            currentTime: 0,
            members: {}
        };

        socket.join(roomId);

        socket.emit("room-created", roomId);

        console.log("Создана комната:", roomId);

    });

    // Подключение к комнате
    socket.on("join-room", (data) => {

        const roomId = typeof data === "string"
            ? data
            : data.roomId;

        const name = typeof data === "string"
            ? "Гость"
            : String(data.name || "Гость").trim().slice(0, 25);

        if (!rooms[roomId]) {
            socket.emit("room-error", "Комната не найдена");
            return;
        }

        // Убираем прежнее подключение этого сокета
        for (const oldRoomId of socket.rooms) {
            if (oldRoomId !== socket.id && rooms[oldRoomId]) {
                delete rooms[oldRoomId].members[socket.id];
                socket.leave(oldRoomId);
                updateMembers(oldRoomId);
            }
        }

        socket.join(roomId);

        rooms[roomId].members[socket.id] = name;

        socket.emit("room-joined", {
            roomId,
            state: rooms[roomId]
        });

        socket.to(roomId).emit("user-joined");

        updateMembers(roomId);

    });

    // Обновление списка участников
    function updateMembers(roomId) {

        if (!rooms[roomId]) return;

        io.to(roomId).emit(
            "members-update",
            Object.entries(rooms[roomId].members).map(([id, name]) => ({
                id,
                name
            }))
        );

        io.to(roomId).emit(
            "participants-update",
            Object.keys(rooms[roomId].members).length
        );

    }

    // Синхронизация видео
    socket.on("video-update", ({ roomId, state }) => {

        if (!rooms[roomId]) return;
        if (!socket.rooms.has(roomId)) return;

        const allowedFields = [
            "videoUrl",
            "playing",
            "currentTime"
        ];

        const safeState = {};

        for (const field of allowedFields) {

            if (state[field] !== undefined) {
                safeState[field] = state[field];
            }

        }

        rooms[roomId] = {
            ...rooms[roomId],
            ...safeState
        };

        socket.to(roomId).emit("video-update", safeState);

    });

    // Чат
    socket.on("chat-message", (data) => {

        if (!data.roomId || !rooms[data.roomId]) return;
        if (!socket.rooms.has(data.roomId)) return;

        const text = String(data.text || "").trim().slice(0, 500);

        if (!text) return;

        const message = {
            id: socket.id,
            name: rooms[data.roomId].members[socket.id],
            text,
            time: new Date().toLocaleTimeString("ru-RU", {
                hour: "2-digit",
                minute: "2-digit"
            })
        };

        io.to(data.roomId).emit("chat-message", message);

    });

    // Отключение
    socket.on("disconnecting", () => {

        for (const roomId of socket.rooms) {

            if (!rooms[roomId]) continue;

            delete rooms[roomId].members[socket.id];

            updateMembers(roomId);

        }

    });

    socket.on("disconnect", () => {

        console.log("Отключился:", socket.id);

    });

});

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {

    console.log(`Together запущен на порту ${PORT}`);

});