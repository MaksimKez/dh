const http = require("http");
const express = require("express");
const cors = require("cors");
const { WebSocketServer } = require("ws");

const hostname = "127.0.0.1";
const port = 4000;
const races = ["orc", "goblin", "troll"];

const app = express();
app.use(cors({ origin: "*" }));

app.get("/", (req, res) => {
  res.type("text/plain").send("Hello World!");
});

app.get(["/return-monster", "/return-monster/"], (req, res) => {
  const monster = {
    race: races[Math.floor(Math.random() * races.length)],
    strength: Math.floor(Math.random() * 5) + 1,
    stamina: Math.floor(Math.random() * 10) + 1,
  };
  res.json(monster);
});

const server = http.createServer(app);
const sockets = new WebSocketServer({ server });

sockets.on("connection", (socket) => {
  const timer = setInterval(() => {
    if (socket.readyState !== socket.OPEN) {
      return;
    }
    const stat = Math.random() < 0.5 ? "strength" : "stamina";
    const delta = Math.floor(Math.random() * 2) + 1;
    socket.send(JSON.stringify({ type: "event", stat, delta }));
  }, 5000);

  socket.on("close", () => clearInterval(timer));
});

server.listen(port, hostname, () => {
  console.log(`Server running at http://${hostname}:${port}/`);
});
