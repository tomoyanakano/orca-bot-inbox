// Card links must survive restarts, so the port is fixed; ORCA_INBOX_PORT exists for tests and port clashes.
export const pagePort = () => Number(process.env.ORCA_INBOX_PORT) || 47615
export const pageUrl = (id, token, port = pagePort()) => `http://127.0.0.1:${port}/items/${id}?token=${token}`
