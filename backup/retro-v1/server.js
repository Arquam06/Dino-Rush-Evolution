// Optional lightweight WebSocket relay for Dino Rush online ghost races.
// This is a relay, not an authoritative game server or matchmaking service.
const WebSocket = require("ws");
const { WebSocketServer } = WebSocket;
const port = Number(process.env.PORT || 3000);
const wss = new WebSocketServer({ port });
let nextId = 1;
const clients = new Map();

function broadcast(payload, except) {
  const data = JSON.stringify(payload);
  for (const [ws, client] of clients) {
    if (ws !== except && ws.readyState === WebSocket.OPEN) ws.send(data);
  }
}
wss.on("connection", ws => {
  const id = String(nextId++);
  const client = { id, name: "Runner" };
  clients.set(ws, client);
  ws.send(JSON.stringify({ type: "joined", id }));
  ws.send(JSON.stringify({ type: "notice", message: "Connected to Dino Rush race relay." }));
  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === "join") {
      client.name = String(msg.name || "Runner").replace(/[<>]/g, "").slice(0, 14);
      broadcast({ type: "notice", message: `${client.name} joined the race.` }, ws);
    } else if (msg.type === "state") {
      const safe = {
        type: "state", id,
        name: client.name,
        x: Math.max(0, Math.min(960, Number(msg.x) || 0)),
        y: Math.max(0, Math.min(340, Number(msg.y) || 0)),
        score: Math.max(0, Math.min(10000000, Number(msg.score) || 0)),
        character: String(msg.character || "rex").slice(0, 20)
      };
      broadcast(safe, ws);
    }
  });
  ws.on("close", () => {
    clients.delete(ws);
    broadcast({ type: "notice", message: `${client.name} left the race.` });
  });
});
console.log(`Dino Rush relay listening on ws://localhost:${port}`);
