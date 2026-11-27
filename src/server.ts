import { createServer } from "node:http";
import next from "next";
import { Server as SocketIOServer } from "socket.io";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "localhost";
const port = parseInt(process.env.PORT || "3000", 10);

async function bootstrap() {
  const app = next({ dev, hostname, port });
  const handle = app.getRequestHandler();

  await app.prepare();

  const httpServer = createServer((req, res) => {
    handle(req, res);
  });

  const io = new SocketIOServer(httpServer, {
    path: "/api/socket",
    addTrailingSlash: false,
  });

  // Expose io globally so Next.js route handlers can emit realtime notifications & chat events
  (globalThis as unknown as { folioIo?: SocketIOServer }).folioIo = io;

  io.on("connection", (socket) => {
    socket.on("join:user", (userId: string) => {
      if (typeof userId === "string" && userId.length > 0) {
        socket.join(`user:${userId}`);
      }
    });

    socket.on("join:conversation", (conversationId: string) => {
      if (typeof conversationId === "string" && conversationId.length > 0) {
        socket.join(`conv:${conversationId}`);
      }
    });

    socket.on("leave:conversation", (conversationId: string) => {
      if (typeof conversationId === "string" && conversationId.length > 0) {
        socket.leave(`conv:${conversationId}`);
      }
    });

    socket.on("chat:typing", (payload: { conversationId: string; handle: string }) => {
      if (payload?.conversationId) {
        socket.to(`conv:${payload.conversationId}`).emit("chat:typing", payload);
      }
    });
  });

  httpServer.listen(port, () => {
    console.info(`> ${process.env.NEXT_PUBLIC_APP_NAME || "Folio"} ready on http://${hostname}:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
