import { Client as SshClient } from 'ssh2'
import net from 'node:net'
import { readFileSync } from 'node:fs'
import type { ConnectionSecret, ProxyConfig, SshConfig } from '@shared/types'

interface ActiveTunnel {
  server: net.Server
  clients: SshClient[]
  localPort: number
}

/**
 * Pure Node.js SSH (single/multi-hop ProxyJump + Agent) and HTTP/SOCKS5 proxy local port-forwarding manager.
 * F012 & F013.
 */
export class TunnelManager {
  private readonly tunnels = new Map<string, ActiveTunnel>()

  async openTunnel(
    connectionId: string,
    sshConfig: SshConfig,
    targetHost: string,
    targetPort: number,
    secret?: ConnectionSecret
  ): Promise<{ host: string; port: number }> {
    await this.closeTunnel(connectionId)

    const clients: SshClient[] = []
    let activeClient: SshClient | null = null

    const hops = [
      ...(sshConfig.jumpHosts ?? []).map((j) => ({
        host: j.host,
        port: j.port || 22,
        username: j.username,
        authType: j.authType,
        privateKeyPath: j.privateKeyPath,
        useAgent: j.authType === 'agent'
      })),
      {
        host: sshConfig.host,
        port: sshConfig.port || 22,
        username: sshConfig.username,
        authType: sshConfig.authType,
        privateKeyPath: sshConfig.privateKeyPath,
        useAgent: Boolean(sshConfig.useAgent || sshConfig.authType === 'agent')
      }
    ]

    try {
      for (const hop of hops) {
        const nextClient = new SshClient()
        const connectOpts: Parameters<SshClient['connect']>[0] = {
          host: hop.host,
          port: hop.port,
          username: hop.username,
          readyTimeout: 12000
        }
        if (hop.useAgent) {
          connectOpts.agent = process.env.SSH_AUTH_SOCK || 'pageant'
        } else if (hop.authType === 'privateKey' && hop.privateKeyPath) {
          connectOpts.privateKey = readFileSync(hop.privateKeyPath)
          if (secret?.sshPassphrase) connectOpts.passphrase = secret.sshPassphrase
        } else if (secret?.sshPassword) {
          connectOpts.password = secret.sshPassword
        }

        if (activeClient) {
          const prev = activeClient
          const hopStream = await new Promise<NodeJS.ReadWriteStream>((resolve, reject) => {
            prev.forwardOut('127.0.0.1', 0, hop.host, hop.port, (err, stream) => {
              if (err) reject(err)
              else resolve(stream)
            })
          })
          connectOpts.sock = hopStream as unknown as net.Socket
        }

        await new Promise<void>((resolve, reject) => {
          nextClient.once('ready', () => resolve())
          nextClient.once('error', (err) => reject(err))
          nextClient.connect(connectOpts)
        })
        clients.push(nextClient)
        activeClient = nextClient
      }
    } catch (err) {
      for (const c of clients) c.end()
      throw err
    }

    const finalClient = activeClient!
    const server = net.createServer((socket) => {
      finalClient.forwardOut(
        '127.0.0.1',
        socket.localPort || 0,
        targetHost,
        targetPort,
        (err, stream) => {
          if (err) {
            socket.destroy(err)
            return
          }
          socket.pipe(stream).pipe(socket)
        }
      )
    })

    const localPort = await new Promise<number>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address()
        if (addr && typeof addr === 'object') resolve(addr.port)
        else reject(new Error('Failed to bind local SSH tunnel port.'))
      })
    })

    this.tunnels.set(connectionId, { server, clients, localPort })
    return { host: '127.0.0.1', port: localPort }
  }

  /** F013: Open a local forwarding port through an HTTP CONNECT or SOCKS5 proxy */
  async openProxyTunnel(
    connectionId: string,
    proxy: ProxyConfig,
    targetHost: string,
    targetPort: number,
    proxyPassword?: string
  ): Promise<{ host: string; port: number }> {
    await this.closeTunnel(connectionId)

    const server = net.createServer((localSocket) => {
      const proxySocket = net.connect({ host: proxy.host, port: proxy.port }, () => {
        if (proxy.type === 'http') {
          const authHeader =
            proxy.username
              ? `Proxy-Authorization: Basic ${Buffer.from(`${proxy.username}:${proxyPassword ?? ''}`).toString('base64')}\r\n`
              : ''
          proxySocket.write(
            `CONNECT ${targetHost}:${targetPort} HTTP/1.1\r\nHost: ${targetHost}:${targetPort}\r\n${authHeader}\r\n`
          )
          proxySocket.once('data', (chunk) => {
            const resp = chunk.toString('utf8')
            if (!resp.includes('200')) {
              localSocket.destroy(new Error(`HTTP proxy CONNECT failed: ${resp.split('\r\n')[0]}`))
              proxySocket.destroy()
              return
            }
            localSocket.pipe(proxySocket).pipe(localSocket)
          })
        } else {
          // SOCKS5 handshake (no-auth or username/password)
          const hasAuth = Boolean(proxy.username)
          proxySocket.write(Buffer.from(hasAuth ? [0x05, 0x01, 0x02] : [0x05, 0x01, 0x00]))
          proxySocket.once('data', () => {
            const sendConnect = (): void => {
              const hostBuf = Buffer.from(targetHost, 'utf8')
              const req = Buffer.alloc(7 + hostBuf.length)
              req[0] = 0x05
              req[1] = 0x01
              req[2] = 0x00
              req[3] = 0x03
              req[4] = hostBuf.length
              hostBuf.copy(req, 5)
              req.writeUInt16BE(targetPort, 5 + hostBuf.length)
              proxySocket.write(req)
              proxySocket.once('data', (reply) => {
                if (reply[1] !== 0x00) {
                  localSocket.destroy(new Error(`SOCKS5 connect failed (code ${reply[1]})`))
                  proxySocket.destroy()
                  return
                }
                localSocket.pipe(proxySocket).pipe(localSocket)
              })
            }
            if (hasAuth) {
              const u = Buffer.from(proxy.username ?? '', 'utf8')
              const p = Buffer.from(proxyPassword ?? '', 'utf8')
              const authBuf = Buffer.concat([Buffer.from([0x01, u.length]), u, Buffer.from([p.length]), p])
              proxySocket.write(authBuf)
              proxySocket.once('data', (authReply) => {
                if (authReply[1] !== 0x00) {
                  localSocket.destroy(new Error('SOCKS5 authentication failed.'))
                  proxySocket.destroy()
                  return
                }
                sendConnect()
              })
            } else {
              sendConnect()
            }
          })
        }
      })
      proxySocket.on('error', (err) => localSocket.destroy(err))
      localSocket.on('error', () => proxySocket.destroy())
    })

    const localPort = await new Promise<number>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address()
        if (addr && typeof addr === 'object') resolve(addr.port)
        else reject(new Error('Failed to bind local proxy tunnel port.'))
      })
    })

    this.tunnels.set(connectionId, { server, clients: [], localPort })
    return { host: '127.0.0.1', port: localPort }
  }

  async closeTunnel(connectionId: string): Promise<void> {
    const existing = this.tunnels.get(connectionId)
    if (!existing) return
    this.tunnels.delete(connectionId)
    await new Promise<void>((resolve) => {
      existing.server.close(() => resolve())
    })
    for (const c of existing.clients) c.end()
  }

  async closeAll(): Promise<void> {
    const ids = Array.from(this.tunnels.keys())
    await Promise.all(ids.map((id) => this.closeTunnel(id)))
  }
}
