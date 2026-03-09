/**
 * Backend implementation of Spectre secrets management.
 * Handles secure storage of Gemini API keys using OS keychain with file fallback.
 *
 * @author Tazul Islam
 */

import { injectable } from '@theia/core/shared/inversify';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  SpectreSecretsService,
  SpectreSecretsServiceClient,
  SpectreSecretsStatus,
} from '../common/protocol/spectre-secrets-service';
import { Keychain } from './auth/keychain';
import { spectreWarn } from '../common/protocol/spectre-types';

const SERVICE_SECTION = 'arduino-ide.spectre';
const ACCOUNT = 'geminiApiKey';

@injectable()
export class SpectreSecretsServiceImpl implements SpectreSecretsService {
  /** Registered frontend clients for status change notifications */
  private readonly clients = new Set<SpectreSecretsServiceClient>();

  private memoryCache = new Map<string, string>();

  private getFallbackFile(model?: string): string {
    const filename = model ? `spectre-${model}.key` : 'spectre.key';
    return path.join(os.homedir(), '.arduino-ide', filename);
  }

  private getKeychain(model?: string): Keychain {
    return new Keychain({
      credentialsSection: SERVICE_SECTION,
      account: model ? `${model}ApiKey` : ACCOUNT,
    });
  }

  private async readKey(model?: string): Promise<string | undefined> {
    const cacheKey = model || 'default';
    if (this.memoryCache.has(cacheKey)) {
      return this.memoryCache.get(cacheKey);
    }

    const keychain = this.getKeychain(model);
    try {
      const keychainKey = await keychain.getStoredCredentials();
      if (keychainKey) {
        this.memoryCache.set(cacheKey, keychainKey);
        return keychainKey;
      }
    } catch {
      // ignore
    }

    try {
      const fileKey = await fs.promises.readFile(this.getFallbackFile(model), 'utf8');
      const key = fileKey.trim();
      if (key) {
        this.memoryCache.set(cacheKey, key);
        return key;
      }
    } catch {
      // ignore
    }

    return undefined;
  }

  private async writeKey(key: string | undefined, model?: string): Promise<void> {
    const cacheKey = model || 'default';
    const keychain = this.getKeychain(model);

    if (!key) {
      await Promise.allSettled([
        keychain.deleteCredentials(),
        this.deleteFile(model),
      ]);
      this.memoryCache.delete(cacheKey);
      return;
    }

    this.memoryCache.set(cacheKey, key);

    try {
      await keychain.storeCredentials(key);
      await Promise.allSettled([this.deleteFile(model)]);
    } catch (error) {
      spectreWarn(
        'Spectre API keychain storage failed; falling back to plaintext file storage.',
        error
      );
      await this.writeFile(key, model);
    }
  }

  private async writeFile(key: string, model?: string): Promise<void> {
    const fallbackFile = this.getFallbackFile(model);
    const dir = path.dirname(fallbackFile);
    await fs.promises.mkdir(dir, { recursive: true });
    await fs.promises.writeFile(fallbackFile, key, { mode: 0o600 });
  }

  private async deleteFile(model?: string): Promise<void> {
    const fallbackFile = this.getFallbackFile(model);
    try {
      await fs.promises.unlink(fallbackFile);
    } catch (error: any) {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  setClient(client: SpectreSecretsServiceClient): void {
    this.clients.add(client);
  }

  disposeClient(client: SpectreSecretsServiceClient): void {
    this.clients.delete(client);
  }

  dispose(): void {
    this.clients.clear();
  }

  async getStatus(): Promise<SpectreSecretsStatus> {
    const key = await this.readKey();
    const claudeKey = await this.readKey('claude');
    const chatGptKey = await this.readKey('chatgpt');
    return {
      hasApiKey: !!key,
      hasClaudeApiKey: !!claudeKey,
      hasChatGptApiKey: !!chatGptKey,
    };
  }

  async getApiKey(model?: string): Promise<string | undefined> {
    if (!model || model.startsWith('gemini')) {
      const envKey = process.env.ARDUINO_GEMINI_API_KEY?.trim();
      if (envKey) return envKey;
    } else if (model.startsWith('claude')) {
      return this.readKey('claude');
    } else if (model.includes('gpt')) {
      return this.readKey('chatgpt');
    }
    return this.readKey(model);
  }

  async setApiKey(apiKey: string, model?: string): Promise<void> {
    let keyName = model;
    if (model?.startsWith('claude')) keyName = 'claude';
    if (model?.includes('gpt')) keyName = 'chatgpt';

    await this.writeKey(apiKey, keyName);
    this.notifyStatusChange(await this.getStatus());
  }

  async clearApiKey(model?: string): Promise<void> {
    let keyName = model;
    if (model?.startsWith('claude')) keyName = 'claude';
    if (model?.includes('gpt')) keyName = 'chatgpt';

    await this.writeKey(undefined, keyName);
    this.notifyStatusChange(await this.getStatus());
  }

  /**
   * Notify all registered frontend clients of API key status changes.
   * Safely handles cases where clients are not yet registered or disconnect during notification.
   */
  private notifyStatusChange(status: SpectreSecretsStatus): void {
    this.clients.forEach((client) => {
      try {
        client.onStatusChange(status);
      } catch (error) {
        // Client notification errors should not break the service
        spectreWarn('Failed to notify secrets service client:', error);
      }
    });
  }
}
