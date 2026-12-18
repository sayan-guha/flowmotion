import type { TimelineConfig } from '../../core/timeline.js';

export type AiProviderId = 'gemini' | 'openai' | 'anthropic' | 'ollama';

export interface AiProviderSettings {
  provider: AiProviderId;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  temperature?: number | null;
}

export interface AiImageInput {
  name?: string;
  mimeType: string;
  dataBase64: string;
}

export interface AiPromptAttachment {
  name: string;
  mimeType: string;
  dataBase64: string;
  size?: number;
}

export interface SavedAttachmentInfo {
  name: string;
  kind: 'image' | 'pdf' | 'text';
  mimeType: string;
  size?: number;
  publicPath?: string;
  storedRelPath?: string;
  extractedPreview?: string;
  pageCount?: number;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
  images?: AiImageInput[];
}

export interface GeneratedFileEdit {
  path: string;
  content: string;
}

export interface AppliedFileChange {
  path: string;
  content: string;
  action: 'created' | 'updated';
}

export interface AiTargetElement {
  id: string;
  label: string;
  category: 'background' | 'text' | 'speech-bubble' | 'character' | 'image' | 'object';
  tagName: string;
  frame: number;
  textPreview?: string;
  rect: { x: number; y: number; width: number; height: number };
  styles: Record<string, string>;
  htmlSnippet: string;
}

export interface ThemeComplianceSummary {
  theme: NewVideoThemeId;
  enforced: boolean;
  valid: boolean;
  retried: boolean;
  usedPrimitives: string[];
  violations: string[];
}

export type AiChatStage = 'questions' | 'storyboard' | 'generate';

export type AiChatResponseType = 'questions' | 'storyboard' | 'video';

export interface AiClarifyingQuestion {
  id: string;
  question: string;
  placeholder?: string;
  suggestions?: string[];
}

export interface StoryboardScene {
  id: string;
  sceneNumber: number;
  title: string;
  durationSeconds: number;
  visuals: string;
  onScreenText: string;
  narration: string;
  notes?: string;
}

export interface VideoStoryboard {
  id: string;
  title: string;
  summary: string;
  tone: string;
  targetAudience?: string;
  totalDurationSeconds: number;
  theme?: NewVideoThemeId;
  language?: string;
  scenes: StoryboardScene[];
}

export interface AiGenerateRequest {
  prompt: string;
  stage?: AiChatStage;
  storyboard?: VideoStoryboard;
  history?: AiChatMessage[];
  activeCompositionId?: string;
  settings?: Partial<AiProviderSettings>;
  attachments?: AiPromptAttachment[];
  targetElement?: AiTargetElement;
  theme?: NewVideoThemeId;
  strictTheme?: boolean;
  language?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
}

export interface AiGenerateResponse {
  responseType?: AiChatResponseType;
  message: string;
  questions?: AiClarifyingQuestion[];
  storyboard?: VideoStoryboard;
  compositionId?: string;
  files: AppliedFileChange[];
  savedAssets?: SavedAttachmentInfo[];
  snapshotId?: string;
  provider: AiProviderId;
  model: string;
  theme?: NewVideoThemeId;
  language?: string;
  durationInFrames?: number;
  themeCompliance?: ThemeComplianceSummary;
  persistedSession?: PersistedVideoRecord;
  narrations?: PersistedNarrationItem[];
  narrationWarning?: string;
}

export interface ProviderStatus {
  id: AiProviderId;
  label: string;
  configured: boolean;
  defaultModel: string;
  envVar: string;
  defaultBaseUrl?: string;
}

export interface PersistedAdminAiSettings {
  provider: AiProviderId;
  model?: string;
  baseUrl?: string;
  temperature?: number | null;
  apiKeys?: Partial<Record<AiProviderId, string>>;
  baseUrls?: Partial<Record<AiProviderId, string>>;
  updatedAt: number;
  updatedBy?: string;
}

export interface PublicAdminAiSettings {
  provider: AiProviderId;
  model?: string;
  baseUrl?: string;
  temperature?: number | null;
  hasApiKey: boolean;
  configuredProviders: AiProviderId[];
  updatedAt?: number;
  updatedBy?: string;
}

export interface UpdateAdminAiSettingsRequest {
  provider: AiProviderId;
  model?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  baseUrl?: string;
  temperature?: number | null;
}

export interface AdminAiSettingsResponse {
  adminManaged: boolean;
  canManageAiSettings: boolean;
  settings: PublicAdminAiSettings | null;
  providers: ProviderStatus[];
}

export interface AiStatusResponse {
  providers: ProviderStatus[];
  defaultProvider: AiProviderId;
  projectRoot: string;
  adminManaged?: boolean;
  canManageAiSettings?: boolean;
  adminSettings?: PublicAdminAiSettings | null;
}

export interface AiModelOption {
  id: string;
  label?: string;
}

export interface AiListModelsRequest {
  provider: AiProviderId;
  apiKey?: string;
  baseUrl?: string;
}

export interface AiListModelsResponse {
  provider: AiProviderId;
  models: AiModelOption[];
}

export interface ProjectContextFile {
  path: string;
  content: string;
}

export interface ProjectContext {
  projectRoot: string;
  rootFile?: ProjectContextFile;
  compositionFiles: string[];
  publicAssets: string[];
  activeCompositionFile?: ProjectContextFile;
}

export interface ParsedAiPayload {
  explanation: string;
  compositionId?: string;
  files: GeneratedFileEdit[];
  narrations?: Array<{ text: string; startFrame?: number; label?: string; voice?: string }>;
}

export interface AiProviderCallInput {
  provider: AiProviderId;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  temperature?: number | null;
  systemPrompt: string;
  messages: AiChatMessage[];
  env?: Record<string, string | undefined>;
}

export interface AiProviderCallResult {
  text: string;
  provider: AiProviderId;
  model: string;
}

export type AiProviderHandler = (input: AiProviderCallInput) => Promise<AiProviderCallResult>;

export type OpenAiTtsVoice =
  | 'alloy'
  | 'ash'
  | 'ballad'
  | 'coral'
  | 'echo'
  | 'fable'
  | 'nova'
  | 'onyx'
  | 'sage'
  | 'shimmer'
  | 'verse';

export type OpenAiTtsModel = 'gpt-4o-mini-tts' | 'tts-1' | 'tts-1-hd';

export interface AiTtsRequest {
  text: string;
  voice?: string;
  model?: string;
  speed?: number;
  instructions?: string;
  language?: string;
  compositionId?: string;
  startFrame?: number;
  targetLabel?: string;
  attachToComposition?: boolean;
  apiKey?: string;
  baseUrl?: string;
}

export interface PersistedNarrationItem {
  id: string;
  text: string;
  voice: string;
  model: string;
  startFrame: number;
  publicPath: string;
  audioUrl: string;
  durationSeconds?: number;
  label?: string;
  autoGenerated?: boolean;
  createdAt: number;
}

export interface AiTtsResponse {
  publicPath: string;
  audioUrl: string;
  voice: string;
  model: string;
  startFrame: number;
  durationSeconds?: number;
  attachedFile?: string;
  snapshotId?: string;
  narration?: PersistedNarrationItem;
  narrations?: PersistedNarrationItem[];
  durationInFrames?: number;
}

export interface UpdateNarrationRequest {
  compositionId: string;
  narrationId: string;
  text: string;
  voice: string;
  startFrame: number;
  apiKey?: string;
  baseUrl?: string;
}

export interface UpdateNarrationResponse {
  narration: PersistedNarrationItem;
  narrations?: PersistedNarrationItem[];
  durationInFrames?: number;
  updatedFile: string;
  regeneratedAudio: boolean;
  snapshotId: string;
}

export interface DeleteNarrationRequest {
  compositionId: string;
  narrationId: string;
}

export interface DeleteNarrationResponse {
  narrationId: string;
  updatedFile: string;
  snapshotId: string;
}

export interface AiTtsSampleRequest {
  voice: string;
  language?: string;
  apiKey?: string;
  baseUrl?: string;
}

export interface AiTtsSampleResponse {
  voice: string;
  language?: string;
  audioUrl: string;
  cached: boolean;
  sampleText: string;
}

export interface AiTtsCallInput {
  projectRoot: string;
  text: string;
  voice?: string;
  model?: string;
  speed?: number;
  instructions?: string;
  language?: string;
  targetLabel?: string;
  startFrame?: number;
  apiKey?: string;
  baseUrl?: string;
  env?: Record<string, string | undefined>;
}

export interface AiTtsCallResult {
  absPath: string;
  publicPath: string;
  audioUrl: string;
  voice: string;
  model: string;
  durationSeconds?: number;
}

export type AiTtsHandler = (input: AiTtsCallInput) => Promise<AiTtsCallResult>;

export interface DirectTextEditRequest {
  compositionId: string;
  oldText: string;
  newText: string;
  tagName?: string;
  elementLabel?: string;
}

export interface DirectTextEditResponse {
  updatedFile: string;
  oldText: string;
  newText: string;
  updatedPropKey?: string;
  snapshotId: string;
}

export type NewVideoThemeId = 'blank' | 'stick' | 'conversation' | 'text-image' | 'charts';

export interface NewVideoRequest {
  compositionId?: string;
  width?: number;
  height?: number;
  fps?: number;
  durationInFrames?: number;
  theme?: NewVideoThemeId;
  strictTheme?: boolean;
  language?: string;
  clearExisting?: boolean;
  autoNarrate?: boolean;
  narrationVoice?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
}

export interface NewVideoResponse {
  compositionId: string;
  createdFiles: string[];
  removedFiles: string[];
  snapshotId: string;
  theme?: NewVideoThemeId;
  strictTheme?: boolean;
  language?: string;
  durationInFrames?: number;
  narrations?: PersistedNarrationItem[];
  narrationWarning?: string;
}

export interface DeleteCompositionRequest {
  compositionId: string;
  deleteFile?: boolean;
}

export interface DeleteCompositionResponse {
  compositionId: string;
  updatedRootFile: string;
  removedFiles: string[];
  snapshotId: string;
}

export interface PersistedUploadedFile {
  id: string;
  name: string;
  kind: 'image' | 'pdf' | 'text';
  mimeType: string;
  size?: number;
  publicPath?: string;
  storedRelPath?: string;
  extractedPreview?: string;
  pageCount?: number;
  uploadedAt: number;
}

export interface PersistedChatEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  responseType?: AiChatResponseType;
  questions?: AiClarifyingQuestion[];
  questionsAnswered?: boolean;
  storyboard?: VideoStoryboard;
  storyboardEdited?: boolean;
  storyboardApproved?: boolean;
  targetLabel?: string;
  attachments?: Array<{
    name: string;
    kind: 'image' | 'pdf' | 'text';
    size?: number;
    publicPath?: string;
    storedRelPath?: string;
  }>;
  savedAssets?: SavedAttachmentInfo[];
  compositionId?: string;
  files?: AppliedFileChange[];
  snapshotId?: string;
  reverted?: boolean;
  provider?: AiProviderId;
  model?: string;
  themeCompliance?: ThemeComplianceSummary;
}

export interface PersistedVideoRecord {
  compositionId: string;
  theme?: NewVideoThemeId;
  strictTheme?: boolean;
  language?: string;
  createdAt: number;
  updatedAt: number;
  width?: number;
  height?: number;
  fps?: number;
  durationInFrames?: number;
  lastPrompt?: string;
  autoNarrate?: boolean;
  narrationVoice?: string;
  narrations?: PersistedNarrationItem[];
  timelineConfig?: TimelineConfig;
  entries: PersistedChatEntry[];
  uploadedFiles: PersistedUploadedFile[];
}

export interface SaveTimelineRequest {
  targetCompositionId?: string;
  overwrite?: boolean;
  config: TimelineConfig;
}

export interface SaveTimelineResponse {
  compositionId: string;
  updatedFiles: string[];
  durationInFrames: number;
  width: number;
  height: number;
  fps: number;
  snapshotId: string;
  config: TimelineConfig;
}

export interface VideoLibraryItem {
  compositionId: string;
  theme?: NewVideoThemeId;
  createdAt: number;
  updatedAt: number;
  width?: number;
  height?: number;
  fps?: number;
  durationInFrames?: number;
  messageCount: number;
  uploadCount: number;
  lastPrompt?: string;
  uploadedFiles: PersistedUploadedFile[];
}

export interface CompositionSourceResponse {
  compositionId: string;
  path: string;
  content: string;
}
