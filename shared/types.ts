// Shared TypeScript contract between frontend, Electron preload, and backend API.

export type ThemeId = 'pcl-sky' | 'warm-paper' | 'obsidian-dark' | 'forest-mint';

export type PluginInstallMethod = 'auto' | 'git' | 'release-zip';

export type AiProviderPreset = 'deepseek' | 'custom';

export type AppBuiltinId = 'chatgpt' | 'antigravity' | 'workbuddy' | 'qoder' | 'claudecode';

export type AppKind = 'desktop' | 'cli';

export type AppAccent =
  | 'emerald'
  | 'indigo'
  | 'amber'
  | 'cyan'
  | 'orange'
  | 'violet'
  | 'rose'
  | 'slate';

export interface AiSettings {
  provider: AiProviderPreset;
  baseUrl: string;
  apiKey: string;
  model: string;
  autoApprove: boolean;
}

export interface GitHubSettings {
  token: string;
  defaultInstallMethod: PluginInstallMethod;
}

export interface AppSettings {
  theme: ThemeId;
  ai: AiSettings;
  github: GitHubSettings;
  autoRefreshSec: number;
  closeToTray: boolean;
}

export interface SettingsPatch {
  theme?: ThemeId;
  ai?: Partial<AiSettings>;
  github?: Partial<GitHubSettings>;
  autoRefreshSec?: number;
  closeToTray?: boolean;
}

export interface AppConfig {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  builtin: boolean;
  kind: AppKind;
  accent: AppAccent;
  executablePath: string;
  workingDir?: string;
  launchArgs: string[];
  launchArgsEnabled?: boolean;
  defaultLaunchArgs?: string[];
  pluginDir: string;
  processNames: string[];
  supportsPlugins: boolean;
  installCommand?: string;
  downloadUrl?: string;
}

export interface AppWithStatus extends AppConfig {
  installed: boolean;
  detectedSource: 'configured' | 'auto' | 'shortcut' | 'missing';
  running: boolean;
  pids: number[];
  memoryMb: number;
  processCount: number;
  pluginCount?: number;
  lastCheckedAt: string;
}

export interface AppUpsertInput {
  id?: string;
  name: string;
  subtitle?: string;
  description?: string;
  kind?: AppKind;
  accent?: AppAccent;
  executablePath: string;
  workingDir?: string;
  launchArgs?: string[];
  launchArgsEnabled?: boolean;
  pluginDir?: string;
  processNames?: string[];
  supportsPlugins?: boolean;
  installCommand?: string;
  downloadUrl?: string;
}

export interface AppActionResult {
  ok: boolean;
  appId: string;
  action: 'launch' | 'stop' | 'restart' | 'open-dir' | 'install';
  message: string;
  pid?: number;
  path?: string;
  logs?: string[];
  app?: AppWithStatus;
}

export type PluginCapability = 'sidecar' | 'skill' | 'hook' | 'mcp' | 'ui' | 'extension';

export type PluginCategory = 'ui' | 'context' | 'usage' | 'productivity' | 'index' | 'other';

export type PluginInstallType = 'native-plugin' | 'cdp-ui' | 'ide-ext';

export interface InstalledPlugin {
  dirName: string;
  id: string;
  name: string;
  displayName: string;
  version: string;
  description: string;
  author: string;
  appId: string;
  path: string;
  repoUrl?: string;
  isGitRepo: boolean;
  sizeBytes: number;
  sizeText: string;
  capabilities: PluginCapability[];
  installType?: PluginInstallType;
  conflictGroup?: string;
  hasInstallScript?: boolean;
  installScriptPath?: string;
  updatedAt?: string;
}

export interface PluginConflict {
  id: string;
  conflictGroup: string;
  severity: 'warning' | 'error';
  plugins: string[];
  title: string;
  description: string;
  suggestion: string;
}

export interface InstalledPluginsResponse {
  appId: string;
  pluginDir: string;
  plugins: InstalledPlugin[];
  conflicts: PluginConflict[];
}

export interface CatalogPlugin {
  id: string;
  repo: string;
  repoUrl: string;
  name: string;
  author: string;
  description: string;
  appId: string;
  category: PluginCategory;
  tags: string[];
  installType: PluginInstallType;
  conflictGroup?: string;
  conflictNote?: string;
  recommendedMethod?: PluginInstallMethod;
  featured?: boolean;
  installed: boolean;
  installedDirName?: string;
  installedVersion?: string;
}

export interface GitHubRepoItem {
  fullName: string;
  name: string;
  owner: string;
  description: string;
  htmlUrl: string;
  cloneUrl: string;
  stars: number;
  forks: number;
  language: string | null;
  topics: string[];
  updatedAt: string;
  defaultBranch: string;
  license?: string | null;
}

export interface GitHubSearchResponse {
  query: string;
  totalCount: number;
  items: GitHubRepoItem[];
  rateLimited?: boolean;
  message?: string;
}

export interface GitHubReleaseAsset {
  name: string;
  downloadUrl: string;
  size: number;
}

export interface GitHubRepoInspectResult {
  ok: boolean;
  message?: string;
  repo?: GitHubRepoItem;
  latestRelease?: {
    tagName: string;
    name: string;
    publishedAt: string;
    htmlUrl: string;
    zipballUrl: string;
    assets: GitHubReleaseAsset[];
  } | null;
  pluginManifest?: Record<string, unknown> | null;
  hasInstallScript?: boolean;
  recommendedMethod?: PluginInstallMethod;
  suggestedDirName?: string;
  suggestedAppId?: string;
  conflictWarning?: string | null;
}

export interface PluginInstallRequest {
  repoUrl: string;
  appId?: string;
  method?: PluginInstallMethod;
  dirName?: string;
  targetDirOverride?: string;
}

export interface PluginInstallResult {
  ok: boolean;
  message: string;
  methodUsed?: PluginInstallMethod;
  plugin?: InstalledPlugin;
  logs: string[];
  needsManualSetup?: boolean;
  setupHint?: string;
  conflicts?: PluginConflict[];
}

export interface PluginActionResult {
  ok: boolean;
  locked?: boolean;
  message: string;
  dirName?: string;
  appId?: string;
  logs?: string[];
  plugin?: InstalledPlugin;
}

export type AiChatRole = 'user' | 'assistant' | 'system';

export interface AiToolCallRecord {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  status: 'executed' | 'pending' | 'approved' | 'rejected' | 'error';
  summary?: string;
  result?: unknown;
}

export interface AiPendingAction {
  actionId: string;
  toolName: string;
  title: string;
  description: string;
  riskLevel: 'low' | 'medium' | 'high';
  arguments: Record<string, unknown>;
  createdAt: string;
}

export interface AiChatMessage {
  id?: string;
  role: AiChatRole;
  content: string;
  reasoningContent?: string;
  toolCalls?: AiToolCallRecord[];
  pendingActions?: AiPendingAction[];
  timestamp?: string;
}

export interface AiTestRequest {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}

export interface AiTestResult {
  ok: boolean;
  latencyMs: number;
  model: string;
  message: string;
}

export interface AiChatRequest {
  messages: Array<{ role: AiChatRole; content: string }>;
  autoApprove?: boolean;
}

export interface AiChatResponse {
  ok: boolean;
  reply: string;
  reasoningContent?: string;
  model?: string;
  toolCalls: AiToolCallRecord[];
  pendingActions: AiPendingAction[];
  error?: string;
}

export interface AiConfirmRequest {
  actionId: string;
  approved: boolean;
}

export interface AiConfirmResponse {
  ok: boolean;
  actionId: string;
  approved: boolean;
  toolName?: string;
  message: string;
  result?: unknown;
}

export type ActivityLogLevel = 'info' | 'success' | 'warn' | 'error';

export type ActivityLogCategory = 'system' | 'app' | 'plugin' | 'ai' | 'settings';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  level: ActivityLogLevel;
  category: ActivityLogCategory;
  message: string;
  detail?: string;
}

export interface HealthResponse {
  ok: boolean;
  version: string;
  uptimeSec: number;
  port: number;
  platform: string;
  dataDir: string;
  timestamp: string;
}

export interface ElectronAPI {
  isElectron: boolean;
  platform: string;
  minimize: () => Promise<void>;
  maximize: () => Promise<void>;
  unmaximize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  close: () => Promise<void>;
  quitApp: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizeChange: (cb: (maximized: boolean) => void) => () => void;
  openExternal: (url: string) => Promise<boolean>;
  selectFile: (options?: {
    title?: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }) => Promise<string | null>;
  selectDirectory: (options?: { title?: string }) => Promise<string | null>;
  getAppVersion: () => Promise<string>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
