import net from 'node:net'
// Keeps tests off the real plugin's fixed port.
const server = net.createServer()
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
process.env.ORCA_INBOX_PORT = String(server.address().port)
await new Promise((resolve) => server.close(resolve))
