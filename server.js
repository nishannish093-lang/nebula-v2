const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = './data.json';
const loadData = () => fs.existsSync(DATA_FILE) ? JSON.parse(fs.readFileSync(DATA_FILE)) : { users: [], messages: [] };
const saveData = (data) => fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));

let onlineUsers = {}; 

io.on('connection', (socket) => {
    socket.on('register', (username) => {
        onlineUsers[username] = socket.id;
        console.log(`${username} connected`);
    });

    socket.on('call-user', ({ to, from, offer, type }) => {
        if (onlineUsers[to]) io.to(onlineUsers[to]).emit('incoming-call', { from, offer, type });
    });

    socket.on('answer-call', ({ to, answer }) => {
        if (onlineUsers[to]) io.to(onlineUsers[to]).emit('call-answered', { answer });
    });

    socket.on('ice-candidate', ({ to, candidate }) => {
        if (onlineUsers[to]) io.to(onlineUsers[to]).emit('ice-candidate', { candidate });
    });

    socket.on('end-call', ({ to }) => {
        if (onlineUsers[to]) io.to(onlineUsers[to]).emit('call-ended');
    });

    socket.on('disconnect', () => {
        for (let u in onlineUsers) if (onlineUsers[u] === socket.id) delete onlineUsers[u];
    });
});

app.post('/signup', (req, res) => {
    const { username, password } = req.body;
    const db = loadData();
    const u = username.toLowerCase().trim();
    if (db.users.find(x => x.username === u)) return res.json({ success: false });
    db.users.push({ username: u, password });
    saveData(db);
    res.json({ success: true });
});

app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const db = loadData();
    const user = db.users.find(x => x.username === username.toLowerCase().trim() && x.password === password);
    res.json({ success: !!user });
});

app.get('/get-messages/:me/:target', (req, res) => {
    const { me, target } = req.params;
    const db = loadData();
    let changed = false;
    db.messages.forEach(m => { 
        if(m.sender === target && m.receiver === me && !m.seen) { m.seen = true; changed = true; } 
    });
    if (changed) saveData(db);
    res.json(db.messages.filter(m => (m.sender === me && m.receiver === target) || (m.sender === target && m.receiver === me)));
});

app.post('/send-message', (req, res) => {
    const db = loadData();
    const msg = { ...req.body, _id: Math.random().toString(36).substr(2,9), time: new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}), seen: false };
    db.messages.push(msg);
    saveData(db);
    res.json({ success: true });
});

app.get('/get-contacts/:me', (req, res) => {
    const db = loadData();
    res.json(db.users.filter(u => u.username !== req.params.me).map(u => ({
        username: u.username,
        unread: db.messages.filter(m => m.sender === u.username && m.receiver === req.params.me && !m.seen).length
    })));
});

server.listen(10000, () => console.log("🚀 Nebula Real-Time Engine Online"));