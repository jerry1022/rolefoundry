import { createServer, type Socket } from "node:net";
export async function captureSmtp() {
  const messages: { from: string; to: string[]; data: string }[] = [],
    sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    let buffer = "",
      inData = false,
      from = "",
      to: string[] = [],
      body: string[] = [];
    socket.setEncoding("utf8");
    socket.write("220 localhost test SMTP\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk;
      while (buffer.includes("\r\n")) {
        const end = buffer.indexOf("\r\n"),
          line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData) {
          if (line === ".") {
            messages.push({ from, to: [...to], data: body.join("\r\n") });
            inData = false;
            socket.write("250 accepted locally\r\n");
          } else body.push(line.startsWith("..") ? line.slice(1) : line);
          continue;
        }
        if (/^EHLO\b/i.test(line)) socket.write("250-localhost\r\n250 8BITMIME\r\n");
        else if (/^HELO\b/i.test(line)) socket.write("250 localhost\r\n");
        else if (/^MAIL FROM:/i.test(line)) {
          from = /<([^>]*)>/.exec(line)?.[1] ?? "";
          to = [];
          body = [];
          socket.write("250 sender ok\r\n");
        } else if (/^RCPT TO:/i.test(line)) {
          to.push(/<([^>]*)>/.exec(line)?.[1] ?? "");
          socket.write("250 recipient ok\r\n");
        } else if (/^DATA$/i.test(line)) {
          inData = true;
          socket.write("354 end with dot\r\n");
        } else if (/^QUIT$/i.test(line)) {
          socket.end("221 bye\r\n");
        } else if (/^RSET$|^NOOP$/i.test(line)) socket.write("250 ok\r\n");
        else socket.write("502 unsupported test command\r\n");
      }
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Missing local SMTP port");
  return {
    port: address.port,
    messages,
    async close() {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    },
  };
}
