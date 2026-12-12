const http = require("http");
const WebSocket = require("ws");

const PORT = process.env.PORT || 8080;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Global Matchmaking WebSocket Server is running");
});

const wss = new WebSocket.Server({ server });

let waitingUsers = [];

wss.on("connection", (ws) => {
  ws.partner = null;
  ws.gender = "any";
  ws.lookingFor = "any";

  ws.on("message", (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch (e) {
      return;
    }

    if (data.type === "find_match") {
      disconnectPartner(ws);
      waitingUsers = waitingUsers.filter((u) => u !== ws);

      ws.gender = data.myGender || "male";
      ws.lookingFor = data.lookingFor || "female";

      const matchIndex = waitingUsers.findIndex((peer) => {
        if (peer === ws || peer.readyState !== WebSocket.OPEN) return false;
        const match1 = ws.lookingFor === "any" || peer.gender === ws.lookingFor;
        const match2 = peer.lookingFor === "any" || ws.gender === peer.lookingFor;
        return match1 && match2;
      });

      if (matchIndex !== -1) {
        const peer = waitingUsers.splice(matchIndex, 1)[0];
        ws.partner = peer;
        peer.partner = ws;

        ws.send(JSON.stringify({ type: "matched", initiator: true }));
        peer.send(JSON.stringify({ type: "matched", initiator: false }));
      } else {
        waitingUsers.push(ws);
        ws.send(JSON.stringify({ type: "waiting" }));
      }
      return;
    }

    if (data.type === "skip") {
      disconnectPartner(ws);
      waitingUsers = waitingUsers.filter((u) => u !== ws);
      return;
    }

    if (ws.partner && ws.partner.readyState === WebSocket.OPEN) {
      ws.partner.send(JSON.stringify(data));
    }
  });

  ws.on("close", () => {
    disconnectPartner(ws);
    waitingUsers = waitingUsers.filter((u) => u !== ws);
  });
});

function disconnectPartner(ws) {
  if (ws.partner) {
    if (ws.partner.readyState === WebSocket.OPEN) {
      ws.partner.send(JSON.stringify({ type: "peer_left" }));
    }
    ws.partner.partner = null;
    ws.partner = null;
  }
}

server.listen(PORT, () => {
  console.log("Server listening on port " + PORT);
});
