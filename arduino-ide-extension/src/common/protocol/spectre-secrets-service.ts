/**
 * Protocol definitions for Spectre secrets management.
 * Defines secure API key storage interfaces.
 *
 * @author Tazul Islam
 */

import { RpcServer } from '@theia/core/lib/common/messaging/proxy-factory';

/**
 * Service path for JSON-RPC communication between frontend and backend.
 * Used by WebSocketConnectionProvider to establish the connection.
 */
export const SpectreSecretsServicePath = '/services/spectre-secrets';

/**
 * DI token for the Spectre secrets service.
 * Used for dependency injection binding and resolution.
 */
export const SpectreSecretsService = Symbol('SpectreSecretsService');

/**
 * Status information about the Spectre API key.
 * Used to communicate key availability between backend and frontend.
 *
 * @property hasApiKey - True if API key is stored in secure storage
 */
export interface SpectreSecretsStatus {
  hasApiKey: boolean; // Gemini
  hasClaudeApiKey?: boolean;
  hasChatGptApiKey?: boolean;
}

/**
 * Backend service interface for managing Spectre API key secrets.
 * Handles secure storage, retrieval, and status notifications for API keys.
 * Extends RpcServer to enable bidirectional communication with frontend clients.
 */
export interface SpectreSecretsService
  extends RpcServer<SpectreSecretsServiceClient> {
  getStatus(): Promise<SpectreSecretsStatus>;
  getApiKey(model?: string): Promise<string | undefined>;
  setApiKey(apiKey: string, model?: string): Promise<void>;
  clearApiKey(model?: string): Promise<void>;

  /**
   * Unregisters a client when connection is closed.
   * Ensures proper cleanup of resources.
   *
   * @param client - Frontend client to remove
   */
  disposeClient(client: SpectreSecretsServiceClient): void;
}

/**
 * Client interface for receiving status updates from the secrets service.
 * Allows the backend to push API key status changes to the frontend.
 */
export interface SpectreSecretsServiceClient {
  /**
   * Called when API key status changes (set, cleared, or validation state changes).
   * @param status The new status of the API key
   */
  onStatusChange(status: SpectreSecretsStatus): void;
}
