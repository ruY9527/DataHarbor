import { Client as SshClient } from 'ssh2'
import net from 'node:net'
import { readFileSync } from 'node:fs'
import type { ConnectionSecret, SshConfig } from '@shared/types'

interface ActiveTunnel {
  server: net.Server
  client: SshClient
  localPort: number
}

/**
 * Pure Node.js SSH local port-forwarding manager.
 * Decouples SSH tunneling from concrete database drivers.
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

    const client = new SshClient()
    const connectOpts: Parameters<SshClient['connect']>[0] = {
      host: sshConfig.host,
      port: sshConfig.port || 22,
      username: sshConfig.username,
      readyTimeout: 12000
    }

    if (sshConfig.authType === 'privateKey' && sshConfig.privateKeyPath) {
      connectOpts.privateKey = readFileSync(sshConfig.privateKeyPath)
      if (secret?.sshPassphrase) {
        connectOpts.passphrase = secret.sshPassphrase
      }
    } else if (secret?.sshPassword) {
      connectOpts.password = secret.sshPassword
    }

    await new Promise<void>((resolve, reject) => {
      client.once('ready', () => resolve())
      client.once('error', (err) => reject(err))
      client.connect(connectOpts)
    })

    const server = net.createServer((socket) => {
      client.forwardOut(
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
        if (addr && typeof addr === 'object') {
          resolve(addr.port)
        } else {
          reject(new Error('Failed to bind local SSH tunnel port.'))
        }
      })
    })

    this.tunnels.set(connectionId, { server, client, localPort })
    return { host: '127.0.0.1', port: localPort }
  }

  async closeTunnel(connectionId: string): Promise<void> {
    const existing = this.tunnels.get(connectionId)
    if (!existing) return
    this.tunnels.delete(connectionId)
    await new Promise<void>((resolve) => {
      existing.server.close(() => resolve())
    })
    existing.client.end()
  }

  async closeAll(): Promise<void> {
    const ids = Array.from(this.tunnels.keys())
    await Promise.all(ids.map((id) => this.closeTunnel(id)))
  }
}
