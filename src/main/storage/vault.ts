import { safeStorage } from 'electron'

export interface SecretVault {
  isAvailable(): boolean
  encrypt(plainText: string): string
  decrypt(cipherText: string): string
}

/**
 * Electron safeStorage-backed vault.
 * Uses OS keychain / DPAPI to encrypt database passwords, SSH secrets, and API keys.
 * Never persists plaintext secrets.
 */
export class ElectronSecretVault implements SecretVault {
  isAvailable(): boolean {
    try {
      return safeStorage.isEncryptionAvailable()
    } catch {
      return false
    }
  }

  encrypt(plainText: string): string {
    if (!plainText) return ''
    if (!this.isAvailable()) {
      throw new Error(
        'OS credential encryption (safeStorage) is unavailable. Refusing to store secrets in plaintext.'
      )
    }
    const encrypted = safeStorage.encryptString(plainText)
    return `safe:${encrypted.toString('base64')}`
  }

  decrypt(cipherText: string): string {
    if (!cipherText) return ''
    if (!cipherText.startsWith('safe:')) {
      throw new Error('Unsupported or unencrypted secret format detected in vault.')
    }
    if (!this.isAvailable()) {
      throw new Error('OS credential encryption (safeStorage) is unavailable to decrypt secrets.')
    }
    const raw = Buffer.from(cipherText.slice(5), 'base64')
    return safeStorage.decryptString(raw)
  }
}

export const electronVault = new ElectronSecretVault()
